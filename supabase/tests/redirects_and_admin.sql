-- Run with the SQL editor after migrations. All fixture writes roll back.
do $$
declare uid uuid:=gen_random_uuid(); outp jsonb; begin
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(uid,uid||'@example.invalid',now(),false);
perform set_config('request.jwt.claim.sub',uid::text,true);
outp:=public.miyo_workspace();
if (outp->>'userId')::uuid is distinct from uid then raise exception 'workspace failed';end if;
if outp->'entitlement'->>'remainingShared' is distinct from '25' then raise exception 'initial quota'; end if;
outp:=public.miyo_workspace('create',jsonb_build_object('key',uid,'hash','abc','link',jsonb_build_object('id',gen_random_uuid(),'code',uid,'title','test','destination','https://example.org/','hostname','example.org')));
if jsonb_array_length(outp->'links')<>1 then raise exception 'missing link';end if;
if outp->'entitlement'->>'remainingShared' is distinct from '24' then raise exception 'first use'; end if;
outp:=public.miyo_workspace('create',jsonb_build_object('key',gen_random_uuid(),'hash','qrtest','qr',jsonb_build_object('id',gen_random_uuid(),'mode','static','title','test','staticPayload','https://example.org','hostname','example.org','recipe','{"foregroundPresetId":"charcoal","foregroundColor":"#101820","backgroundColor":"#FFFFFF","marginModules":4,"errorCorrectionLevel":"M","libraryName":"qrcode","libraryVersion":"1.5.4"}'::jsonb)));
if jsonb_array_length(outp->'qr')<>1 or outp->'entitlement'->>'remainingShared'<>'23' then raise exception 'qr/usage failed';end if;

insert into public.qr_codes(id,workspace_id,creator_id,mode,linked_link_id,hostname,recipe)
select uid,workspace_id,uid,'dynamic',id,'example.org','{}' from public.links where code=uid::text;
perform public.miyo_count_visit(link_id) from public.miyo_lookup(uid::text);
perform public.miyo_count_visit(link_id,uid::text) from public.miyo_lookup(uid::text,uid::text);
outp:=public.miyo_analytics()->0;
if outp->>'clicks' is distinct from '1' or outp->>'scans' is distinct from '1' or outp ? 'current' then raise exception 'traffic mismatch'; end if;
begin
  perform public.miyo_admin_stats();
  raise exception 'regular member had admin access';
exception when insufficient_privilege then null; end;
update auth.users set raw_app_meta_data='{"role":"admin"}' where id=uid;
if not (public.miyo_admin_stats() ? 'Users') then raise exception 'missing stats'; end if;
update auth.users set raw_app_meta_data='{}' where id=uid;
insert into private.admin_google_accounts values(uid||'@example.invalid');
if public.miyo_workspace()->>'isAdmin'<>'false' then raise exception 'email alone'; end if;
insert into auth.identities(user_id,provider,provider_id,identity_data)
values(uid,'google',uid,jsonb_build_object('sub',uid,'email',uid||'@example.invalid','email_verified',true));
if public.miyo_workspace()->>'isAdmin' is distinct from 'true' then raise exception 'google admin'; end if;
perform public.miyo_admin_stats();
perform public.miyo_workspace('remove_link',jsonb_build_object('id',outp->>'id'));
if exists(select from public.miyo_lookup(uid::text)) then raise exception 'deleted still resolves';end if;
perform public.miyo_workspace('create',jsonb_build_object('key',gen_random_uuid(),'hash','new','link',jsonb_build_object('id',gen_random_uuid(),'code',uid,'title','second','destination','https://example.org/new','hostname','example.org')));
if (select destination from public.miyo_lookup(uid::text)) is distinct from 'https://example.org/new' then raise exception 'reuse failed';end if;
if exists(select from public.miyo_lookup(uid::text,uid::text)) then raise exception 'stale qr'; end if;
update public.links set status='deleted' where code=uid::text;
if exists(select from public.links where code=uid::text) then raise exception 'admin delete';end if;
perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
if public.miyo_analytics()<>'[]'::jsonb then raise exception 'workspace isolation'; end if;
raise exception 'rollback_success';
exception when others then if sqlerrm <> 'rollback_success' then raise;end if; end $$;
select true as passed,has_function_privilege('anon','public.miyo_admin_stats()','EXECUTE') as anonymous_workspace;
