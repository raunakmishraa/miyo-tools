-- Tie invitations to the verified account, even if the address later changes.
alter table private.team_seats
  add column recipient_id uuid references auth.users(id) on delete cascade,
  add column seen_at timestamptz;
update private.team_seats set recipient_id=member_id where member_id is not null;
update private.team_seats s set recipient_id=a.id from auth.users a
  where s.member_id is null and lower(a.email)=s.email and a.email_confirmed_at is not null;
update private.team_seats set expires_at=now() where recipient_id is null and expires_at>now();
create index team_inbox on private.team_seats(recipient_id,expires_at) where member_id is null;
create table private.team_replies(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  outcome text not null check(outcome in ('accepted','declined')),
  sent_at timestamptz not null default now(),
  seen_at timestamptz
);
create index team_replies_owner on private.team_replies(owner_id,sent_at);
create table private.invitation_attempts(
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  since timestamptz not null default now(),
  attempts int not null default 1
);
revoke all on private.team_replies,private.invitation_attempts from public,anon,authenticated;

-- Only mark the items actually rendered by the signed-in user's Teams page.
create function public.miyo_team_unread(seen uuid[] default '{}') returns boolean
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
  if cardinality(seen)>0 then
    update private.team_seats set seen_at=now() where recipient_id=u and member_id is null
      and id=any(seen) and seen_at is null;
    update private.team_replies set seen_at=now() where owner_id=u and id=any(seen) and seen_at is null;
  end if;
  return exists(select from private.team_seats where recipient_id=u and member_id is null
    and seen_at is null and expires_at>now())
    or exists(select from private.team_replies where owner_id=u and seen_at is null
      and sent_at>now()-interval '7 days');
end $$;
revoke all on function public.miyo_team_unread(uuid[]) from public,anon;
grant execute on function public.miyo_team_unread(uuid[]) to authenticated;

create or replace function public.miyo_team(action text default 'read', value text default '', seat uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  addr text;
  t uuid;
  invited private.team_seats%rowtype;
  cap int;
  recipient uuid;
  tries int;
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
    -- Limit account lookups. Return expected failures so the attempt count commits.
    insert into private.invitation_attempts as x(owner_id) values(u)
      on conflict(owner_id) do update set
        attempts=case when x.since<=now()-interval '1 hour' then 1 else x.attempts+1 end,
        since=case when x.since<=now()-interval '1 hour' then now() else x.since end
      returning attempts into tries;
    if tries>30 then return jsonb_build_object('error','RATE_LIMIT'); end if;
    select a.id into recipient from auth.users a
      where lower(a.email)=value and a.email_confirmed_at is not null and not a.is_anonymous
      and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
      and not exists(select from public.profiles p where p.id=a.id and p.suspended_at is not null);
    if recipient is null then return jsonb_build_object('error','NOT_REGISTERED'); end if;
    if exists(select from private.team_seats where owner_id=u and recipient_id=recipient)
      then return jsonb_build_object('error','ALREADY_INVITED'); end if;
    insert into private.team_seats(owner_id,email,recipient_id) values(u,value,recipient);
  elsif action='accept' then
    if t is not null or exists(select from private.teams where owner_id=u)
      or private.personal_plan(u)<>'free' then raise exception 'HAS_PLAN'; end if;
    select * into invited from private.team_seats where id=seat and recipient_id=u
      and member_id is null and expires_at>now() for update;
    if not found then raise exception 'INVITE_MISSING'; end if;
    perform from private.teams where owner_id=invited.owner_id for update;
    select member_limit into cap from public.plans where id=private.personal_plan(invited.owner_id);
    if (select count(*) from private.team_seats where owner_id=invited.owner_id and member_id is not null)>=cap then raise exception 'TEAM_FULL'; end if;
    update private.team_seats set member_id=u,accepted_at=clock_timestamp() where id=seat;
    insert into private.team_replies(owner_id,email,outcome) values(invited.owner_id,invited.email,'accepted');
  elsif action in ('remove','decline') then
    delete from private.team_seats where id=seat and
      ((action='remove' and (owner_id=u or member_id=u)) or
       (member_id is null and recipient_id=u and expires_at>now())) returning * into invited;
    if not found then raise exception 'INVITE_MISSING'; end if;
    if invited.member_id is null and invited.recipient_id=u then
      insert into private.team_replies(owner_id,email,outcome) values(invited.owner_id,invited.email,'declined');
    end if;
  elsif action='close' then
    delete from private.teams where owner_id=u and not exists(select from private.team_seats
      where owner_id=u and (member_id is not null or expires_at>now()));
    if not found then raise exception 'TEAM_NOT_EMPTY'; end if;
  elsif action is distinct from 'read' then raise exception 'INVALID'; end if;
  delete from private.team_replies where owner_id=u and sent_at<=now()-interval '7 days';
  return jsonb_build_object(
    'replies',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,
      'outcome',outcome,'sent',sent_at,'unread',seen_at is null) order by sent_at desc)
      from private.team_replies where owner_id=u),'[]'),
    'name',(select name from private.teams where owner_id=u),
    'joined',(select jsonb_build_object('name',a.name,'id',s.id,'active',private.plan_owner(u)=s.owner_id)
      from private.team_seats s join private.teams a using(owner_id) where s.member_id=u),
    'seats',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,
      'status',case when member_id is null then 'Pending' when private.plan_owner(member_id)=u then 'Active' else 'Over limit' end)
      order by accepted_at,id) from private.team_seats where owner_id=u and (member_id is not null or expires_at>now())),'[]'),
    'invites',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',a.name,'owner',o.email,
      'plan',private.personal_plan(a.owner_id),'expires',s.expires_at,'unread',s.seen_at is null))
      from private.team_seats s join private.teams a using(owner_id) join auth.users o on o.id=a.owner_id
      where s.recipient_id=u and s.member_id is null and s.expires_at>now()),'[]')
  );
end $$;
