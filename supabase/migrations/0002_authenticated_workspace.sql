-- Authenticated workspace boundary. No caller-supplied owner, plan or usage.
create function public.miyo_workspace(action text default 'read', payload jsonb default '{}')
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
  ent jsonb;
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
    perform pg_advisory_xact_lock(hashtextextended(subject,0));
    insert into private.daily_usage(utc_day,scope,subject_digest,count)
      values(d,'ip_shared',subject,0),(d,'account_links',u::text,0),(d,'account_qr',u::text,0)
      on conflict do nothing;
    ent := private.resolve_entitlement(u,subject,d);
    if ent->>'planId'='free' then
      update private.daily_usage set count=count+link_cost+qr_cost
        where utc_day=d and scope='ip_shared' and subject_digest=subject and count+link_cost+qr_cost<=5;
      if not found then raise exception 'QUOTA'; end if;
    else
      if (ent->>'remainingLinks')::int<link_cost or (ent->>'remainingQr')::int<qr_cost then raise exception 'QUOTA'; end if;
      update private.daily_usage set count=count+case scope when 'account_links' then link_cost else qr_cost end
        where utc_day=d and subject_digest=u::text and scope in ('account_links','account_qr');
    end if;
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
    perform private.redeem_activation_code(u,payload->>'digest');
  end if;
  return jsonb_build_object('workspace',w,'userId',u,'entitlement',private.resolve_entitlement(u,subject,d),
    'links',(select coalesce(jsonb_agg(a order by a.created_at desc),'[]') from public.links a where workspace_id=w),
    'qr',(select coalesce(jsonb_agg(b order by b.created_at desc),'[]') from public.qr_codes b where workspace_id=w));
end $$;
revoke all on function public.miyo_workspace(text,jsonb) from public,anon;
grant execute on function public.miyo_workspace(text,jsonb) to authenticated;

create function public.miyo_resolve(short_code text) returns table(status text,destination text)
language sql stable security definer set search_path='' as $$
 select l.status,case when l.status='active' then l.destination end from public.links l
 join public.profiles p on p.id=l.creator_id where l.code=short_code and p.suspended_at is null
$$;
revoke all on function public.miyo_resolve(text) from public;
grant execute on function public.miyo_resolve(text) to anon,authenticated;
