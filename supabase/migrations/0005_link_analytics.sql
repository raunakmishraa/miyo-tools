-- One bucket per active link/day. No visitor identifiers or referrer data.
create table private.link_daily (
  link_id uuid references public.links(id) on delete cascade,
  day date not null,
  clicks bigint not null default 0,
  scans bigint not null default 0,
  primary key (link_id,day)
);
revoke all on private.link_daily from public, anon, authenticated;

create function public.miyo_visit(short_code text, qr_source text default null)
returns table(status text, destination text)
language plpgsql security definer set search_path='' as $$
declare
  item record;
  scanned int := 0;
begin
  select l.id,l.status,l.destination into item
  from public.links l join public.profiles p on p.id=l.creator_id
  where l.code=short_code and p.suspended_at is null;
  if not found then return; end if;
  if item.status='active' then
    if qr_source is not null and exists (
      select from public.qr_codes q where q.linked_link_id=item.id and q.id::text=qr_source
    ) then scanned:=1; end if;
    insert into private.link_daily as t(link_id,day,clicks,scans)
      values(item.id,(now() at time zone 'utc')::date,1-scanned,scanned)
      on conflict(link_id,day) do update set clicks=t.clicks+excluded.clicks,scans=t.scans+excluded.scans;
  end if;
  return query select item.status,case when item.status='active' then item.destination end;
end $$;
revoke all on function public.miyo_visit(text,text) from public;
grant execute on function public.miyo_visit(text,text) to anon,authenticated;

create function public.miyo_analytics() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,'title',l.title,'code',l.code,'clicks',a.clicks,'scans',a.scans,
    'current',a.recent,'previous',a.previous) order by a.clicks desc,l.created_at desc),'[]'::jsonb)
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
revoke all on function public.miyo_analytics() from public,anon;
grant execute on function public.miyo_analytics() to authenticated;
