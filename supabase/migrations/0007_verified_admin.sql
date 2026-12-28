-- Deployment-specific addresses are provisioned separately by a database owner.
create table private.admin_google_accounts(email text primary key);
revoke all on private.admin_google_accounts from public, anon, authenticated;

create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select from auth.users u join public.profiles p on p.id=u.id
    where u.id=auth.uid() and p.suspended_at is null and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<=now())
      and (u.raw_app_meta_data->>'role'='admin' or exists(
        select from auth.identities i join private.admin_google_accounts a
          on lower(i.identity_data->>'email')=a.email
        where i.user_id=u.id and i.provider='google'
          and lower(u.email)=a.email and i.identity_data->>'email_verified'='true'
      ))
  )
$$;
revoke all on function private.is_platform_admin() from public, anon, authenticated;

-- Return the same decision in the existing bootstrap call without a second round trip.
do $$
declare
  bootstrap text := pg_get_functiondef('public.miyo_workspace(text,jsonb)'::regprocedure);
  stats text := pg_get_functiondef('public.miyo_admin_stats()'::regprocedure);
  old_check text := $check$not exists(select from auth.users u join public.profiles p on p.id=u.id
    where u.id=auth.uid() and p.suspended_at is null and u.raw_app_meta_data->>'role'='admin')$check$;
begin
  if strpos(stats,old_check)=0 or strpos(bootstrap,'''workspace'',w,''userId'',u')=0 then
    raise exception 'Unexpected admin or workspace definition';
  end if;
  execute replace(stats,old_check,'not private.is_platform_admin()');
  execute replace(bootstrap,'''workspace'',w,''userId'',u',
    '''workspace'',w,''userId'',u,''isAdmin'',private.is_platform_admin()');
end $$;
