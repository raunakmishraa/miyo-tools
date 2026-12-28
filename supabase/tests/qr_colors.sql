-- Validate contact destinations and plan boundaries without storing fixtures.
do $$
declare
  u uuid:=gen_random_uuid();
  payload jsonb;
  destination text;
  recipe jsonb:='{"foregroundColor":"#123456","backgroundColor":"#FFFFFF","marginModules":4,"errorCorrectionLevel":"M"}';
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,u||'@example.invalid',now(),false);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.headers','{}',true);
  perform public.miyo_workspace();
  foreach destination in array array['tel:+9779812345678','sms:12345','mailto:user@example.org'] loop
    payload:=jsonb_build_object('key',gen_random_uuid(),'hash','contact','qr',jsonb_build_object(
      'id',gen_random_uuid(),'mode','static','title','test','hostname','Contact','staticPayload',destination,'recipe',recipe));
    perform public.miyo_workspace('create',payload);
  end loop;
  payload:=jsonb_set(payload,'{key}',to_jsonb(gen_random_uuid()));
  begin
    perform public.miyo_workspace('create',jsonb_set(payload,'{qr,recipe,backgroundColor}','"#FFFFEE"'));
    raise exception 'Free background accepted';
  exception when others then if sqlerrm<>'UPGRADE_QR' then raise;end if;end;
  begin
    perform public.miyo_workspace('create',jsonb_set(payload,'{qr,recipe,foregroundColor}','"#EEEEEE"'));
    raise exception 'Low contrast accepted';
  exception when others then if sqlerrm<>'INVALID_COLORS' then raise;end if;end;
  begin
    perform public.miyo_workspace('create',jsonb_set(payload,'{qr,staticPayload}','"javascript:alert(1)"'));
    raise exception 'Unexpected scheme accepted';
  exception when others then if sqlerrm<>'INVALID_URL' then raise;end if;end;
  if public.miyo_workspace()->'entitlement'->>'remainingShared'<>'22' then raise exception 'wrong balance'; end if;
  raise exception 'rollback_success';
exception when others then if sqlerrm<>'rollback_success' then raise;end if;end $$;
select true as passed;
