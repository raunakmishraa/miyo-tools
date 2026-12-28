insert into public.plans(id,name,unlimited_links,daily_shared_limit,monthly_limit,member_limit,active)
values ('starter','Business Starter',false,1500,10000,15,true),
       ('business','Business Pro',true,1500,10000,25,true),
       ('enterprise','Custom',false,null,null,null,false)
on conflict(id) do update set name=excluded.name,unlimited_links=excluded.unlimited_links,
  daily_shared_limit=excluded.daily_shared_limit, monthly_limit=excluded.monthly_limit,
  member_limit=excluded.member_limit,active=excluded.active,term_days=null,link_limit=null,qr_limit=null;

-- Retain existing RPC signatures, grants and locking. Fail closed on definition drift.
do $$
declare patch record; src text;
begin
 for patch in select * from (values
 ('private.personal_plan(uuid)', $a$('go','pro')$a$, $a$('go','pro','starter','business')$a$),
 ('private.redeem_activation_code(uuid,text)', $a$('go','pro')$a$, $a$('go','pro','starter','business')$a$),
 ('public.miyo_admin_plan(uuid,uuid,text,integer)', $a$('go','pro','free')$a$, $a$('go','pro','starter','business','free')$a$),
 ('private.resolve_entitlement(uuid,text,date)', $a$'unlimitedLinks',false$a$, $a$'unlimitedLinks',p.unlimited_links$a$),
 ('private.resolve_entitlement(uuid,text,date)', $a$scope in ('account_links','account_qr')$a$, $a$(scope='account_qr' or (scope='account_links' and not p.unlimited_links))$a$),
 ('public.miyo_admin_users(text,integer)', $a$scope in ('account_links','account_qr')$a$, $a$(scope='account_qr' or (scope='account_links' and not pl.unlimited_links))$a$),
 ('private.charge_creation(uuid,text,date,integer,jsonb)', '<cost then', $a$<(cost-case when (ent->>'unlimitedLinks')::boolean then link_cost else 0 end) then$a$),
 ('private.validate_qr(jsonb,boolean)', $a$is distinct from 'M'$a$,
 $a$is distinct from (case when q#>>'{recipe,logo}' is null then 'M' else 'H' end)$a$),
 ('private.validate_qr(jsonb,boolean)', 'if basic and', $a$
  if q#>'{recipe,logo}' is not null and (
    private.personal_plan(private.plan_owner(auth.uid())) not in ('starter','business')
    or jsonb_typeof(q#>'{recipe,logo}')<>'string'
    or length(q#>>'{recipe,logo}')>30000
    or q#>>'{recipe,logo}' !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$'
  ) then raise exception 'UPGRADE_QR'; end if;
  if basic and$a$)
 ) as changes(fn,old_text,new_text)
 loop
   src:=pg_get_functiondef(patch.fn::regprocedure);
   if strpos(src,patch.old_text)=0 then raise exception 'Definition changed %',patch.fn; end if;
   execute replace(src,patch.old_text,patch.new_text);
 end loop;
end $$;

-- One unique index reserves primary and extra aliases atomically.
create table private.routes(
 code text primary key, link_id uuid not null references public.links on delete cascade,
 main boolean not null default false
);
create index routes_link on private.routes(link_id);
insert into private.routes select code,id,true from public.links where status<>'deleted';
create trigger reserved_route before insert on private.routes for each row execute function private.guard_root_alias();
create function private.sync_routes() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='deleted' then delete from private.routes where link_id=new.id;
 elsif tg_op='INSERT' or new.code is distinct from old.code then
   delete from private.routes where link_id=new.id and main;
   insert into private.routes values(new.code,new.id,true);
 end if;
 return new;
end $$;
revoke all on function private.sync_routes() from public,anon,authenticated;
create trigger sync_routes after insert or update of code,status on public.links
for each row execute function private.sync_routes();
create or replace function public.miyo_lookup(short_code text, qr_source text default null)
returns table(link_id uuid,status text,destination text)
language sql stable security definer set search_path='' as $$
  select l.id,l.status,case when l.status='active' then l.destination end
  from public.links l join public.profiles p on p.id=l.creator_id
  where l.id=(select link_id from private.routes where code=short_code) and l.status<>'deleted' and p.suspended_at is null
    and not exists (select from public.qr_codes q
      where q.id=case when qr_source ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then qr_source::uuid end
      and q.linked_link_id<>l.id)
$$;

create table private.campaigns(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.profiles on delete cascade,
 name text not null check(length(name) between 1 and 80),unique(owner_id,name)
);
create table private.campaign_links(
 link_id uuid primary key references public.links on delete cascade,
 campaign_id uuid not null references private.campaigns on delete cascade
);
create index campaign_members on private.campaign_links(campaign_id);

create function public.miyo_business(action text default 'read',target uuid default null,val text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); sponsor uuid:=private.plan_owner(u);
begin
 perform pg_advisory_xact_lock(hashtextextended(sponsor::text,1));
 if sponsor is distinct from private.plan_owner(u) or private.personal_plan(sponsor) not in ('starter','business')
   or not exists(select from public.profiles p join auth.users a on a.id=p.id
     where p.id=u and p.suspended_at is null and not a.is_anonymous
       and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now()))
 then raise insufficient_privilege; end if;
 if action='create' then
   insert into private.campaigns(owner_id,name) values(u,btrim(val));
 elsif action='delete' then
   delete from private.campaigns where owner_id=u and id=target;
 elsif action in ('assign','add','remove') then
   perform from public.links where id=target and creator_id=u and status in ('active','paused') for update;
   if not found then raise insufficient_privilege; end if;
   if action='assign' then
     delete from private.campaign_links where link_id=target;
     if val<>'' then
       insert into private.campaign_links select target,id from private.campaigns where id=val::uuid and owner_id=u;
       if not found then raise insufficient_privilege; end if;
     end if;
   elsif action='add' then
     if val !~ '^[a-zA-Z0-9_-]{3,48}$' then raise exception 'INVALID_ALIAS'; end if;
     perform private.charge_creation(u,u::text,(now() at time zone 'utc')::date,1,null);
     insert into private.routes(code,link_id) values(val,target);
     insert into private.creation_requests(user_id,idempotency_key,payload_hash,resource_type,response_json,cost_units)
     values(u,gen_random_uuid()::text,md5(val),'link','{}',1);
   else
     delete from private.routes where link_id=target and code=val and not main;
   end if;
 elsif action<>'read' then raise exception 'INVALID'; end if;
 return jsonb_build_object(
 'campaigns',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name)
   from private.campaigns where owner_id=u),'[]'),
 'links',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'code',l.code,'title',l.title,
   'campaign',c.campaign_id,'aliases',array(select code from private.routes where link_id=l.id and not main order by code),
   'clicks',a.clicks,'scans',a.scans) order by l.created_at desc)
   from public.links l left join private.campaign_links c on c.link_id=l.id
   cross join lateral (select coalesce(sum(clicks),0) clicks,coalesce(sum(scans),0) scans
      from private.link_daily where link_id=l.id) a
   where l.creator_id=u and l.status in ('active','paused')),'[]'));
end $$;
revoke all on function public.miyo_business(text,uuid,text) from public,anon;
grant execute on function public.miyo_business(text,uuid,text) to authenticated;
