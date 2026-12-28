-- Keep the row and its foreign keys. The colon cannot occur in a public alias.
create function private.release_alias() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.status='deleted' then new.code := 'deleted:' || new.id; end if;
  return new;
end $$;
create trigger release_alias before insert or update of status,code on public.links
for each row execute function private.release_alias();
update public.links set code='deleted:'||id where status='deleted';

-- Resolve against current state without waiting on a hot analytics bucket.
create function public.miyo_lookup(short_code text, qr_source text default null)
returns table(link_id uuid,status text,destination text)
language sql stable security definer set search_path='' as $$
  select l.id,l.status,case when l.status='active' then l.destination end
  from public.links l join public.profiles p on p.id=l.creator_id
  where l.code=short_code and l.status<>'deleted' and p.suspended_at is null
    and not exists (select from public.qr_codes q
      where q.id=case when qr_source ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then qr_source::uuid end
      and q.linked_link_id<>l.id)
$$;

-- Use the resolved ID so reuse cannot credit a different link.
create function public.miyo_count_visit(target_id uuid,qr_source text default null)
returns void language sql security definer set search_path='' as $$
  insert into private.link_daily as d(link_id,day,clicks,scans)
  select l.id,(now() at time zone 'utc')::date,
    (q.id is null)::int,(q.id is not null)::int
  from public.links l left join public.qr_codes q on q.linked_link_id=l.id
    and q.id=case when qr_source ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then qr_source::uuid end
  where l.id=target_id and l.status='active'
  on conflict(link_id,day) do update set clicks=d.clicks+excluded.clicks, scans=d.scans+excluded.scans
$$;
revoke all on function public.miyo_lookup(text,text),public.miyo_count_visit(uuid,text) from public;
grant execute on function public.miyo_lookup(text,text),public.miyo_count_visit(uuid,text) to anon,authenticated;

create function public.miyo_admin_stats() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from auth.users u join public.profiles p on p.id=u.id
    where u.id=auth.uid() and p.suspended_at is null and u.raw_app_meta_data->>'role'='admin')
  then raise insufficient_privilege; end if;
  return (select jsonb_build_object('Users',count(*),'New users · 7 days',
    count(*) filter(where created_at>=now()-interval '7 days')) from auth.users)
  || (select jsonb_build_object('Active links',count(*) filter(where status='active'),
    'Paused links',count(*) filter(where status='paused'),'Blocked links',count(*) filter(where status='blocked'),
    'Deleted links',count(*) filter(where status='deleted')) from public.links)
  || (select jsonb_build_object('Static QR codes',count(*) filter(where mode='static'),
    'Dynamic QR codes',count(*) filter(where mode='dynamic')) from public.qr_codes)
  || (select jsonb_build_object('Total clicks',coalesce(sum(clicks),0),'Total scans',coalesce(sum(scans),0),
    'Clicks · 7 UTC dates',coalesce(sum(clicks) filter(where day>=today-6),0),
    'Scans · 7 UTC dates',coalesce(sum(scans) filter(where day>=today-6),0))
    from private.link_daily,(select (now() at time zone 'utc')::date today) t);
end $$;
revoke all on function public.miyo_admin_stats() from public,anon;
grant execute on function public.miyo_admin_stats() to authenticated;
