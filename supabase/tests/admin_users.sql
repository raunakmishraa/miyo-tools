-- All users and subscription actions are rolled back.
do $$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  item jsonb; subscription_id uuid; invite uuid; expiry timestamptz;
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
    select x,x||'@example.invalid',now(),false from unnest(array[a,b,c]) x;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.miyo_workspace();
  begin
    perform public.miyo_admin_users();
    raise exception 'unauthorized directory';
  exception when insufficient_privilege then null;end;
  begin
    perform public.miyo_admin_plan(b,null,'go',1);
    raise exception 'unauthorized write';
  exception when insufficient_privilege then null;end;
  update auth.users set raw_app_meta_data='{"role":"admin"}' where id=a;
  item:=public.miyo_admin_users(b::text)->'users'->0;
  if item->>'plan' is distinct from 'Free' then raise exception 'missing new user';end if;
  perform public.miyo_admin_plan(b,null,'go',3);
  item:=public.miyo_admin_users(b::text)->'users'->0;
  subscription_id:=(item->>'subscription')::uuid;
  expiry:=(item->>'expires')::timestamptz;
  if subscription_id is null or item->>'plan'<>'Go' or expiry<>now()+interval '3 months' then raise exception 'assignment';end if;
  begin
    perform public.miyo_admin_plan(b,null,'free',0);
    raise exception 'stale write';
  exception when others then if sqlerrm<>'STALE_PLAN' then raise;end if;end;
  perform public.miyo_admin_plan(b,subscription_id,'go',1);
  item:=public.miyo_admin_users(b::text)->'users'->0;
  if (item->>'expires')::timestamptz<>expiry+interval '1 month' then raise exception 'extension';end if;
  perform public.miyo_admin_plan(b,(item->>'subscription')::uuid,'pro',6);
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.miyo_team('create','Test team');
  invite:=(public.miyo_team('invite',c||'@example.invalid')->'seats'->0->>'id')::uuid;
  perform set_config('request.jwt.claim.sub',c::text,true);
  perform public.miyo_workspace();
  perform public.miyo_team('accept','',invite);
  perform public.miyo_workspace('create',jsonb_build_object('key',c,'hash','test','link',jsonb_build_object(
    'id',c,'code',c,'destination','https://example.org','title','test','hostname','example.org')));
  perform set_config('request.jwt.claim.sub',a::text,true);
  item:=public.miyo_admin_users(c::text)->'users'->0;
  if item->>'plan' is distinct from 'Pro' or item->>'ownerId'<>b::text or item->>'today'<>'1'
    or item->>'poolMonth'<>'1' or jsonb_array_length(item->'members')<>1 then raise exception 'team usage';end if;
  begin
    perform public.miyo_admin_plan(c,null,'go',1);
    raise exception 'team bypass';
  exception when others then if sqlerrm<>'TEAM_MEMBER' then raise;end if;end;
  perform public.miyo_admin_plan(b,(item->>'subscription')::uuid,'free',0);
  if public.miyo_admin_users(c::text)->'users'->0->>'plan' is distinct from 'Free' or
    (select count(*) from private.audit_logs where actor=a::text and target=b::text)<>4
    then raise exception 'revocation or audit';end if;
  raise exception 'rollback_success';
exception when others then if sqlerrm<>'rollback_success' then raise;end if;end $$;
select true as passed,has_function_privilege('anon','public.miyo_admin_users(text,integer)','execute') as anonymous_access;
