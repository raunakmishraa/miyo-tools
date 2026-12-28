-- Fixtures are rolled back on success and on error.
do $$
declare u uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); sub uuid; c uuid;
 alias_code text:=gen_random_uuid()::text; ent jsonb; q jsonb:='{"mode":"static","staticPayload":"https://example.com","recipe":{"foregroundColor":"#000000","backgroundColor":"#ffffff","marginModules":4,"errorCorrectionLevel":"H","logo":"data:image/png;base64,iVBORw0KGgoAA=="}}';
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data)
 values(u,u||'@example.invalid',now(),false,'{"role":"admin"}');
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.headers','{}',true);
 perform public.miyo_workspace();
 begin
   perform public.miyo_business();
   raise exception 'free campaign access';
 exception when insufficient_privilege then null; end;
 begin
   perform private.validate_qr(q,true);
   raise exception 'free logo';
 exception when others then if sqlerrm<>'UPGRADE_QR' then raise; end if; end;
 perform public.miyo_admin_plan(u,null,'starter',1);
 select id into sub from public.subscriptions where user_id=u;
 perform private.validate_qr(q,false);
 perform public.miyo_workspace('create',jsonb_build_object('key',gen_random_uuid(),'hash','new',
  'link',jsonb_build_object('id',l,'title','Test','code',l,'destination','https://example.com','hostname','example.com')));
 c:=(public.miyo_business('create',null,'Launch')#>>'{campaigns,0,id}')::uuid;
 perform public.miyo_business('assign',l,c::text);
 perform public.miyo_business('add',l,alias_code);
 if (select link_id from public.miyo_lookup(alias_code)) is distinct from l then raise exception 'lookup'; end if;
 begin
   perform public.miyo_business('add',l,l::text);
   raise exception 'collision';
 exception when unique_violation then null; end;
 ent:=public.miyo_workspace()->'entitlement';
 if ent->>'remainingMonth'<>'9998' or ent->>'teamLimit'<>'15' then raise exception 'starter %',ent;end if;
 perform public.miyo_admin_plan(u,sub,'business',3);
 update private.daily_usage set count=1500 where subject_digest=u::text and scope='account_qr';
 perform private.charge_creation(u,'test',current_date,1,null);
 begin
   perform private.charge_creation(u,'test',current_date,0,q);
   raise exception 'qr over limit';
 exception when others then if sqlerrm<>'QUOTA' then raise;end if;end;
 ent:=public.miyo_workspace()->'entitlement';
 if ent->>'remainingMonth'<>'8500' or ent->>'teamLimit'<>'25' then raise exception 'pro %',ent;end if;
 perform public.miyo_workspace('remove_link',jsonb_build_object('id',l));
 if exists(select from private.routes where link_id=l) then raise exception 'alias retained';end if;
 raise exception 'rollback_success';
exception when others then if sqlerrm<>'rollback_success' then raise; end if; end $$;
select true as passed;
