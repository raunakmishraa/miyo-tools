-- Plans and calendar terms. Keep historical plan keys for audit records.
alter table public.plans drop constraint plans_id_check;
alter table public.plans add constraint plans_id_check check (id in ('free','go','pro','starter','business','enterprise'));
alter table public.plans add column monthly_limit integer, add column member_limit integer;
update public.plans set active=false where id in ('starter','business','enterprise');
insert into public.plans(id,name,daily_shared_limit,monthly_limit,member_limit)
values ('free','Free',25,250,2),('go','Go',50,500,4),('pro','Pro',100,1000,7)
on conflict(id) do update set daily_shared_limit=excluded.daily_shared_limit,
  monthly_limit=excluded.monthly_limit,member_limit=excluded.member_limit,active=true;
alter table private.activation_codes add column term_months integer check(term_months in (1,3,6,12));

create table private.teams(
  owner_id uuid primary key references public.profiles on delete cascade,
  name text not null check(length(name) between 1 and 60)
);
create table private.team_seats(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references private.teams on delete cascade,
  email text not null check(length(email)<=254),
  member_id uuid unique references public.profiles on delete cascade,
  accepted_at timestamptz,
  expires_at timestamptz not null default now()+interval '7 days',
  check (owner_id<>member_id),
  unique(owner_id,email)
);
create index team_pending on private.team_seats(email) where member_id is null;
revoke all on private.teams,private.team_seats from public,anon,authenticated;

create function private.personal_plan(who uuid) returns text
language sql stable set search_path='' as $$
  select coalesce((select plan_id from public.subscriptions where user_id=who
    and revoked_at is null and effective_at<=now() and expires_at>now()
    and plan_id in ('go','pro') order by expires_at desc limit 1),'free')
$$;

-- After a downgrade, only the first seats in acceptance order inherit the plan.
create function private.plan_owner(who uuid) returns uuid
language sql stable set search_path='' as $$
  select coalesce((select s.owner_id from private.team_seats s
    join public.profiles u on u.id=s.owner_id and u.suspended_at is null
    join public.plans p on p.id=private.personal_plan(s.owner_id)
    where s.member_id=who and
    (select count(*) from private.team_seats x where x.owner_id=s.owner_id
      and (x.accepted_at,x.id)<(s.accepted_at,s.id)) < p.member_limit),who)
$$;

-- Email-addressed in-app invitations. No public bearer links or user directory.
create function public.miyo_team(action text default 'read', value text default '', seat uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  addr text;
  t uuid;
  invited private.team_seats%rowtype;
  cap int;
begin
  select lower(a.email) into addr from auth.users a join public.profiles p on p.id=a.id
    where a.id=u and a.email_confirmed_at is not null and not a.is_anonymous
      and p.suspended_at is null and (a.banned_until is null or a.banned_until<=now()) for update of a;
  if addr is null then raise insufficient_privilege; end if;
  select owner_id into t from private.team_seats where member_id=u;
  if action='create' then
    if t is not null or length(trim(value)) not between 1 and 60 then raise exception 'INVALID_TEAM'; end if;
    insert into private.teams values(u,trim(value));
  elsif action='invite' then
    perform from private.teams where owner_id=u for update;
    if not found then raise insufficient_privilege; end if;
    value:=lower(trim(value));
    if value=addr or value !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'INVALID_EMAIL'; end if;
    delete from private.team_seats where owner_id=u and member_id is null and expires_at<=now();
    select member_limit into cap from public.plans where id=private.personal_plan(u);
    if (select count(*) from private.team_seats where owner_id=u)>=cap then raise exception 'TEAM_FULL'; end if;
    insert into private.team_seats(owner_id,email) values(u,value);
  elsif action='accept' then
    if t is not null or exists(select from private.teams where owner_id=u)
      or private.personal_plan(u)<>'free' then raise exception 'HAS_PLAN'; end if;
    select * into invited from private.team_seats where id=seat and email=addr
      and member_id is null and expires_at>now() for update;
    if not found then raise exception 'INVITE_MISSING'; end if;
    perform from private.teams where owner_id=invited.owner_id for update;
    select member_limit into cap from public.plans where id=private.personal_plan(invited.owner_id);
    if (select count(*) from private.team_seats where owner_id=invited.owner_id and member_id is not null)>=cap then raise exception 'TEAM_FULL'; end if;
    update private.team_seats set member_id=u,accepted_at=clock_timestamp() where id=seat;
  elsif action='remove' then
    delete from private.team_seats where id=seat and
      (owner_id=u or member_id=u or (member_id is null and email=addr));
    if not found then raise exception 'INVITE_MISSING'; end if;
  elsif action='close' then
    delete from private.teams where owner_id=u and not exists(select from private.team_seats
      where owner_id=u and (member_id is not null or expires_at>now()));
    if not found then raise exception 'TEAM_NOT_EMPTY'; end if;
  elsif action is distinct from 'read' then raise exception 'INVALID'; end if;
  return jsonb_build_object(
    'name',(select name from private.teams where owner_id=u),
    'joined',(select jsonb_build_object('name',a.name,'id',s.id,'active',private.plan_owner(u)=s.owner_id)
      from private.team_seats s join private.teams a using(owner_id) where s.member_id=u),
    'seats',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,
      'status',case when member_id is null then 'Pending' when private.plan_owner(member_id)=u then 'Active' else 'Over limit' end)
      order by accepted_at,id) from private.team_seats where owner_id=u and (member_id is not null or expires_at>now())),'[]'),
    'invites',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',a.name,'owner',o.email,
      'plan',private.personal_plan(a.owner_id),'expires',s.expires_at))
      from private.team_seats s join private.teams a using(owner_id) join auth.users o on o.id=a.owner_id
      where s.email=addr and s.member_id is null and s.expires_at>now()),'[]')
  );
end $$;
revoke all on function public.miyo_team(text,text,uuid) from public,anon;
grant execute on function public.miyo_team(text,text,uuid) to authenticated;

-- Retain daily accounting independently of whether a created resource is later removed.
create index usage_subject_day on private.daily_usage(subject_digest,utc_day);
insert into private.daily_usage(utc_day,scope,subject_digest,count)
select (created_at at time zone 'utc')::date,'account_links',user_id::text,sum(cost_units)
from private.creation_requests
where created_at>=date_trunc('month',now() at time zone 'utc') at time zone 'utc'
group by 1,3 on conflict do nothing;

create or replace function private.resolve_entitlement(p_user_id uuid,p_ip_digest text,p_utc_day date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  sponsor uuid:=private.plan_owner(p_user_id);
  p public.plans%rowtype;
  daily int;
  monthly int;
  expiry timestamptz;
begin
  select * into strict p from public.plans where id=private.personal_plan(sponsor);
  select max(expires_at) into expiry from public.subscriptions where user_id=sponsor
    and plan_id=p.id and revoked_at is null and effective_at<=now() and expires_at>now();
  select coalesce(sum(count),0),coalesce(sum(count) filter(where utc_day=p_utc_day),0)
    into monthly,daily from private.daily_usage where subject_digest=sponsor::text
      and scope in ('account_links','account_qr')
      and utc_day between date_trunc('month',p_utc_day::timestamp)::date and p_utc_day;
  if p.id='free' then
    select coalesce(max(count),0) into daily from private.daily_usage
      where utc_day=p_utc_day and scope='ip_shared' and subject_digest=p_ip_digest;
  end if;
  return jsonb_build_object('planId',p.id,'planName',p.name,'sharedLimit',p.daily_shared_limit,
    'monthlyLimit',p.monthly_limit,'remainingMonth',greatest(0,p.monthly_limit-monthly),
    'remainingDay',greatest(0,p.daily_shared_limit-daily),
    'remainingShared',greatest(0,least(p.daily_shared_limit-daily,p.monthly_limit-monthly)),
    'usedToday',daily,'extended',p.id<>'free','teamLimit',p.member_limit,'inherited',sponsor<>p_user_id,
    'scope',case when p.id='free' then 'ip_utc_day' else 'account_term' end,
    'resetsAtUtc',(p_utc_day+1)::timestamp at time zone 'utc','expiresAtUtc',expiry,
    'unlimitedLinks',false,'linkLimit',null,'qrLimit',null,'remainingLinks',null,'remainingQr',null,
    'usedTodayLinks',0,'usedTodayQr',0);
end $$;

create function private.charge_creation(u uuid,subject text,d date,link_cost int,q jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sponsor uuid;
  ent jsonb;
  cost int:=link_cost+case when q is null then 0 else 1 end;
begin
  perform from private.team_seats where member_id=u for share;
  sponsor:=private.plan_owner(u);
  perform pg_advisory_xact_lock(hashtextextended(sponsor::text,1));
  perform pg_advisory_xact_lock(hashtextextended(subject,0));
  ent:=private.resolve_entitlement(u,subject,d);
  if sponsor<>private.plan_owner(u) then raise exception 'CONFLICT'; end if;
  if (ent->>'remainingMonth')::int<cost then raise exception 'MONTHLY_QUOTA'; end if;
  if (ent->>'remainingDay')::int<cost then raise exception 'QUOTA'; end if;
  if ent->>'planId'='free' then
    if q is not null and (q->>'mode' is distinct from 'static' or q->>'linkedLinkId' is not null
      or q->'recipe' is distinct from '{"foregroundPresetId":"charcoal","foregroundColor":"#101820","backgroundColor":"#FFFFFF","marginModules":4,"errorCorrectionLevel":"M","libraryName":"qrcode","libraryVersion":"1.5.4"}'::jsonb)
    then raise exception 'UPGRADE_QR'; end if;
    insert into private.daily_usage as x(utc_day,scope,subject_digest,count)
      values(d,'ip_shared',subject,cost) on conflict(utc_day,scope,subject_digest)
      do update set count=x.count+cost;
  end if;
  insert into private.daily_usage as x(utc_day,scope,subject_digest,count)
    values(d,'account_links',sponsor::text,link_cost),(d,'account_qr',sponsor::text,cost-link_cost)
    on conflict(utc_day,scope,subject_digest) do update set count=x.count+excluded.count;
end $$;
revoke all on function private.charge_creation(uuid,text,date,int,jsonb),
  private.personal_plan(uuid),private.plan_owner(uuid) from public,anon,authenticated;

create or replace function private.redeem_activation_code(
  p_user_id uuid,
  p_code_digest text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_code private.activation_codes%rowtype;
  v_active_sub_id uuid;
  v_sub public.subscriptions%rowtype;
begin
  select id into v_active_sub_id
  from public.subscriptions
  where user_id = p_user_id
    and revoked_at is null
    and expires_at > timezone('utc', now())
  limit 1;

  if v_active_sub_id is not null then
    raise exception 'ACTIVE_TERM_EXISTS';
  end if;

  select * into v_code
  from private.activation_codes
  where code_digest = p_code_digest
  for update;

  if not found or v_code.plan_id not in ('go','pro') or v_code.term_months is null or v_code.revoked_at is not null or v_code.redeemed_at is not null then
    raise exception 'INVALID_CODE';
  end if;

  update private.activation_codes
  set redeemed_by = p_user_id, redeemed_at = timezone('utc', now())
  where code_digest = p_code_digest;

  insert into public.subscriptions (
    user_id, plan_id, link_limit_override, qr_limit_override, effective_at, expires_at
  )
  values (
    p_user_id,
    v_code.plan_id,
    v_code.link_limit_override,
    v_code.qr_limit_override,
    timezone('utc', now()),
    timezone('utc', now()) + make_interval(months => v_code.term_months)
  )
  returning * into v_sub;

  insert into private.audit_logs (actor, action, target, details)
  values (
    p_user_id::text,
    'activation_code.redeem',
    v_sub.id::text,
    jsonb_build_object('plan_id', v_code.plan_id, 'term_months', v_code.term_months)
  );

  return jsonb_build_object(
    'subscriptionId', v_sub.id,
    'planId', v_sub.plan_id,
    'effectiveAt', v_sub.effective_at,
    'expiresAt', v_sub.expires_at
  );
end;
$$;


-- Authenticated workspace boundary. No caller-supplied owner, plan or usage.
create or replace function public.miyo_workspace(action text default 'read', payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid();
  w uuid;
  member auth.users%rowtype;
  d date := (now() at time zone 'utc')::date;
  headers jsonb := nullif(current_setting('request.headers',true),'')::jsonb;
  network text := coalesce(headers->>'cf-connecting-ip',trim((regexp_split_to_array(headers->>'x-forwarded-for',','))[1]),auth.uid()::text);
  subject text := encode(sha256(convert_to(d::text || ':' || network,'UTF8')),'hex');
  l jsonb := payload->'link';
  q jsonb := payload->'qr';
  dest text := l->>'destination';
  link_cost int := case when l is null then 0 else 1 end;
  qr_cost int := case when q is null then 0 else 1 end;

  key_id text := payload->>'key';
  prior text;
begin
  select * into member from auth.users where id=u and not is_anonymous and email_confirmed_at is not null
    and (banned_until is null or banned_until<=now()) for update;
  if not found or exists(select 1 from public.profiles where id=u and suspended_at is not null)
    then raise exception 'UNAUTHORIZED'; end if;
  w := private.ensure_personal_workspace(u,member.email,left(coalesce(member.raw_user_meta_data->>'full_name',split_part(member.email,'@',1)),80));
  if payload ? 'workspace' and (payload->>'workspace')::uuid is distinct from w then raise exception 'UNAUTHORIZED'; end if;
  if action='create' then
    select payload_hash into prior from private.creation_requests where user_id=u and idempotency_key=key_id;
    if found then
      if prior is distinct from payload->>'hash' then raise exception 'CONFLICT'; end if;
      return jsonb_build_object('replay',true);
    end if;
    if link_cost+qr_cost=0 then raise exception 'INVALID'; end if;
    perform private.charge_creation(u,subject,d,link_cost,q);
    insert into private.creation_requests(user_id,idempotency_key,payload_hash,resource_type,response_json,cost_units)
      values(u,key_id,payload->>'hash',case when q is null then 'link' else 'qr' end,'{}',link_cost+qr_cost);
  end if;
  if l is not null and action in ('create','edit') then
    if dest is null or dest !~* '^https?://[a-z0-9.-]+[.][a-z0-9-]+(:[0-9]+)?([/?#]|$)' or dest ~ '[[:space:][:cntrl:]]' or strpos(dest,chr(92))>0
      then raise exception 'INVALID_URL'; end if;
    if action='create' then
      if l->>'code' !~ '^[a-zA-Z0-9_-]{3,48}$' or lower(l->>'code') in ('app','api','auth','admin','tools','assets','report','plans','settings') then raise exception 'INVALID_ALIAS'; end if;
      insert into public.links(id,workspace_id,creator_id,code,title,destination,hostname)
        values((l->>'id')::uuid,w,u,l->>'code',l->>'title',dest,l->>'hostname');
    else
      update public.links set title=l->>'title',destination=dest,hostname=l->>'hostname',status=l->>'status',
        archived_at=(l->>'archivedAt')::timestamptz,version=version+1,updated_at=now()
        where id=(l->>'id')::uuid and workspace_id=w and status in ('active','paused')
          and l->>'status' in ('active','paused') and version=(l->>'version')::int-1;
      if not found then raise exception 'CONFLICT'; end if;
    end if;
  end if;
  if action='create' and q is not null then
    if q->>'mode'='dynamic' and not exists(select 1 from public.links where workspace_id=w and id=(q->>'linkedLinkId')::uuid and status='active') then raise exception 'INVALID_LINK'; end if;
    if q->>'mode'='static' and (q->>'staticPayload' !~* '^https?://' or octet_length(q->>'staticPayload')>2048) then raise exception 'INVALID_URL'; end if;
    insert into public.qr_codes(id,workspace_id,creator_id,title,mode,static_payload,linked_link_id,hostname,recipe)
      values((q->>'id')::uuid,w,u,q->>'title',q->>'mode',q->>'staticPayload',(q->>'linkedLinkId')::uuid,q->>'hostname',q->'recipe');
  elsif action='rename' then
    update public.qr_codes set title=q->>'title',version=version+1,updated_at=now()
      where workspace_id=w and id=(q->>'id')::uuid and version=(q->>'version')::int-1;
    if not found then raise exception 'CONFLICT'; end if;
  elsif action='remove_link' then
    update public.links set status='deleted',destination=null,title='',hostname=null,version=version+1,updated_at=now()
      where workspace_id=w and id=(payload->>'id')::uuid;
  elsif action='remove_qr' then
    delete from public.qr_codes where workspace_id=w and id=(payload->>'id')::uuid;
  elsif action='redeem' then
    if exists(select from private.team_seats where member_id=u) then raise exception 'TEAM_MEMBER'; end if;
    perform private.redeem_activation_code(u,payload->>'digest');
  end if;
  return jsonb_build_object('workspace',w,'userId',u,'isAdmin',private.is_platform_admin(),'entitlement',private.resolve_entitlement(u,subject,d),
    'links',(select coalesce(jsonb_agg(a order by a.created_at desc),'[]') from public.links a where workspace_id=w),
    'qr',(select coalesce(jsonb_agg(b order by b.created_at desc),'[]') from public.qr_codes b where workspace_id=w));
end $$;

create or replace function public.miyo_analytics() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,'title',l.title,'code',l.code,'clicks',a.clicks,'scans',a.scans) || case when private.personal_plan(private.plan_owner(auth.uid()))<>'free' then jsonb_build_object(
    'current',a.recent,'previous',a.previous) else '{}'::jsonb end order by a.clicks desc,l.created_at desc),'[]'::jsonb)
  from public.links l
  join public.workspace_members m on m.workspace_id=l.workspace_id
  join public.profiles p on p.id=m.user_id
  cross join lateral (
    select coalesce(sum(clicks),0) clicks, coalesce(sum(scans),0) scans,
      coalesce(sum(clicks) filter(where day>=today-6),0) recent,
      coalesce(sum(clicks) filter(where day between today-13 and today-7),0) previous
    from private.link_daily, (select (now() at time zone 'utc')::date today) dates
    where link_id=l.id
  ) a
  where m.user_id=auth.uid() and p.suspended_at is null and l.status<>'deleted'
$$;
