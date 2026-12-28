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
perform public.miyo_report(uid::text,'spam','test');
perform public.miyo_request_deletion();
if exists(select from public.miyo_resolve(uid::text)) then raise exception 'suspension failed'; end if;
raise exception 'rollback_success';
exception when others then if sqlerrm <> 'rollback_success' then raise;end if; end $$;
select true as passed,has_function_privilege('anon','public.miyo_workspace(text,jsonb)','EXECUTE') as anonymous_workspace;
