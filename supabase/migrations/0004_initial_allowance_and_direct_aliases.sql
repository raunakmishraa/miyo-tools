-- Preserve the installed functions and grants, including any deployment-specific settings.
-- An aggregate always returns one row, even before the first daily usage insert.
do $$
declare
  entitlement text := pg_get_functiondef('private.resolve_entitlement(uuid,text,date)'::regprocedure);
  creation text := pg_get_functiondef('private.create_link_atomic(uuid,uuid,text,date,text,text,text,text,text,text,text)'::regprocedure);
begin
  if strpos(entitlement,'coalesce(count, 0)')=0 or strpos(creation,'''/r/''')=0 then
    raise exception 'Unexpected baseline. Check installed functions before migrating.';
  end if;
  execute replace(entitlement,'coalesce(count, 0)','coalesce(max(count), 0)');
  execute replace(creation,'''/r/''','''/''');
end $$;

-- Protect root routes on all new writes, without invalidating legacy links.
create function private.guard_root_alias() returns trigger
language plpgsql set search_path='' as $$
begin
  if lower(new.code) in ('api','app','auth','tools','assets','admin','r','report',
    'plans','settings','privacy','terms','help','sign-in','signin','logout','callback',
    'static','public','brand','favicon','robots','sitemap','well-known','health','status',
    'support','security','miyo','links','qr') then
    raise exception 'INVALID_ALIAS';
  end if;
  return new;
end $$;
create trigger guard_root_alias before insert or update of code on public.links
for each row execute function private.guard_root_alias();
