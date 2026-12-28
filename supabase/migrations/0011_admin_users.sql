create index creation_requests_by_member on private.creation_requests(user_id,created_at);

-- Return one bounded page. Never expose Auth records or link destinations.
create function public.miyo_admin_users(search_text text default '', page_no integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare result jsonb;
begin
  if not private.is_platform_admin() then raise insufficient_privilege; end if;
  if page_no is null or page_no<1 then raise exception 'INVALID_PAGE'; end if;
  with matches as materialized (
    select a.id,a.email,a.created_at,p.display_name,
      case when p.suspended_at is not null or a.banned_until>now() then 'Suspended'
           when a.email_confirmed_at is null then 'Unverified' else 'Verified' end as state
    from auth.users a left join public.profiles p on p.id=a.id
    where a.deleted_at is null and not a.is_anonymous
      and strpos(lower(concat_ws(' ',a.email,p.display_name,a.id)),lower(trim(coalesce(search_text,''))))>0
  ), batch as materialized (
    select * from matches order by created_at desc,id limit 20 offset (page_no-1)::bigint*20
  ), people as materialized (
    select b.*,coalesce(s.owner_id,b.id) team_owner,private.plan_owner(b.id) sponsor
    from batch b left join private.team_seats s on s.member_id=b.id
  )
  select jsonb_build_object('total',(select count(*) from matches),'users',coalesce(jsonb_agg(
    jsonb_build_object('id',u.id,'email',u.email,'name',u.display_name,'status',u.state,
      'registered',u.created_at,'plan',pl.name,'expires',sub.expires_at,'subscription',sub.id,
      'dailyLimit',pl.daily_shared_limit,'monthlyLimit',pl.monthly_limit,'seats',pl.member_limit,
      'today',usage.today,'month',usage.monthly,'qr',usage.qr,
      'poolToday',pool.today,'poolMonth',pool.monthly,
      'team',t.name,'ownerId',u.team_owner,'ownerEmail',o.email,
      'members',coalesce((select jsonb_agg(jsonb_build_object('email',coalesce(m.email,s.email),
        'status',case when s.member_id is null then 'Pending' when private.plan_owner(s.member_id)=s.owner_id
                       then 'Active' else 'Over limit' end) order by s.accepted_at,s.id)
        from private.team_seats s left join auth.users m on m.id=s.member_id
        where s.owner_id=u.team_owner and (s.member_id is not null or s.expires_at>now())),'[]')
    ) order by u.created_at desc,u.id),'[]')) into result
  from people u join public.plans pl on pl.id=private.personal_plan(u.sponsor)
  left join private.teams t on t.owner_id=u.team_owner
  left join auth.users o on o.id=u.team_owner
  left join lateral (
    select id,expires_at from public.subscriptions where user_id=u.sponsor and plan_id=pl.id
      and revoked_at is null and effective_at<=now() and expires_at>now() order by expires_at desc limit 1
  ) sub on true
  cross join lateral (
    select coalesce(sum(cost_units) filter(where created_at>=current_date),0) today,
      coalesce(sum(cost_units),0) monthly,count(*) filter(where resource_type='qr') qr
    from private.creation_requests where user_id=u.id and created_at>=date_trunc('month',now())
  ) usage
  cross join lateral (
    select coalesce(sum(count) filter(where utc_day=current_date),0) today,coalesce(sum(count),0) monthly
    from private.daily_usage where subject_digest=u.sponsor::text and scope in ('account_links','account_qr')
      and utc_day>=date_trunc('month',now())::date
  ) pool;
  return result;
end $$;

-- Compare the subscription the administrator reviewed under the same user lock
-- used by code redemption. Replacing a term and logging it commit together.
create function public.miyo_admin_plan(target_user uuid, expected_subscription uuid, new_plan text, months integer)
returns void language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  account auth.users%rowtype;
  prior public.subscriptions%rowtype;
  next_id uuid;
begin
  if not private.is_platform_admin() then raise insufficient_privilege; end if;
  if new_plan is null or new_plan not in ('go','pro','free') or months is null
     or (new_plan='free' and months<>0) or (new_plan<>'free' and months not in (1,3,6,12))
     then raise exception 'INVALID_PLAN'; end if;
  select * into account from auth.users where id=target_user and deleted_at is null and not is_anonymous for update;
  if not found then raise exception 'ACCOUNT_MISSING'; end if;
  if exists(select from private.team_seats where member_id=target_user) then raise exception 'TEAM_MEMBER'; end if;
  select * into prior from public.subscriptions where user_id=target_user and revoked_at is null
    and effective_at<=now() and expires_at>now() order by expires_at desc limit 1 for update;
  if prior.id is distinct from expected_subscription or (new_plan='free' and prior.id is null)
     then raise exception 'STALE_PLAN'; end if;
  if new_plan<>'free' then
    if account.email_confirmed_at is null or account.banned_until>now() or
       exists(select from public.profiles where id=target_user and suspended_at is not null)
       then raise exception 'INACTIVE_ACCOUNT'; end if;
    if not exists(select from public.profiles where id=target_user) then
      perform private.ensure_personal_workspace(target_user,account.email,split_part(account.email,'@',1));
    end if;
  end if;
  update public.subscriptions set revoked_at=now() where id=prior.id;
  if new_plan<>'free' then
    insert into public.subscriptions(user_id,plan_id,effective_at,expires_at)
      values(target_user,new_plan,now(),(case when prior.plan_id=new_plan then prior.expires_at else now() end)
        +make_interval(months=>months)) returning id into next_id;
  end if;
  insert into private.audit_logs(actor,action,target,details)
    values(auth.uid()::text,case when new_plan='free' then 'subscription.revoke' else 'subscription.assign' end,
      target_user::text,jsonb_build_object('previous',prior.id,'previousPlan',prior.plan_id,
      'subscription',next_id,'plan',new_plan,'months',months));
end $$;
revoke all on function public.miyo_admin_users(text,integer), public.miyo_admin_plan(uuid,uuid,text,integer) from public,anon;
grant execute on function public.miyo_admin_users(text,integer), public.miyo_admin_plan(uuid,uuid,text,integer) to authenticated;
