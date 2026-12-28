-- Rollback-only test of shared limits, link isolation, QR gating and seat transitions.
do $$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  invite uuid; result jsonb; day date:=(now() at time zone 'utc')::date;
  payload jsonb:=jsonb_build_object('key',a,'hash','fixture','link',jsonb_build_object(
    'id',a,'code',a,'destination','https://example.org','title','test','hostname','example.org'));
  qr jsonb:=jsonb_build_object('id',b,'mode','dynamic','linkedLinkId',a,'title','test','hostname','example.org','recipe','{"foregroundColor":"#112233","backgroundColor":"#FAFAEE","errorCorrectionLevel":"M","marginModules":4}'::jsonb);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
    select x,x||'@example.invalid',now(),false from unnest(array[a,b,c]) x;
  perform set_config('request.headers',jsonb_build_object('cf-connecting-ip',a)::text,true);
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.miyo_workspace();
  perform public.miyo_team('create','Example');
  result:=public.miyo_team('invite',b||'@example.invalid');
  invite:=(result->'seats'->0->>'id')::uuid;
  perform public.miyo_team('invite',c||'@example.invalid');
  begin
    perform public.miyo_team('invite','third@example.invalid');
    raise exception 'seat overflow';
  exception when others then if sqlerrm<>'TEAM_FULL' then raise;end if;end;
  begin
    perform public.miyo_workspace('create',payload||jsonb_build_object('qr',qr));
    raise exception 'dynamic bypass';
  exception when others then if sqlerrm<>'UPGRADE_QR' then raise;end if;end;
  perform public.miyo_workspace('create',payload);
  perform set_config('request.jwt.claim.sub',c::text,true);
  perform public.miyo_workspace();
  begin
    perform public.miyo_team('accept','',invite);
    raise exception 'invite theft';
  exception when others then if sqlerrm<>'INVITE_MISSING' then raise;end if;end;
  update private.daily_usage set count=25 where scope='ip_shared' and utc_day=day
    and subject_digest=encode(sha256(convert_to(day::text||':'||a,'UTF8')),'hex');
  begin
    perform public.miyo_workspace('create',payload);
    raise exception 'IP limit bypass';
  exception when others then if sqlerrm<>'QUOTA' then raise;end if;end;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.miyo_workspace();
  perform public.miyo_team('accept','',invite);
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into private.activation_codes(code_digest,plan_id,term_days,term_months,issued_by)
    values(a::text,'go',90,3,'test'),(b::text,'pro',360,12,'test');
  perform public.miyo_workspace('redeem',jsonb_build_object('digest',a));
  if not (public.miyo_analytics()->0 ? 'current') then raise exception 'growth missing';end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  result:=public.miyo_workspace();
  if result->'links'<>'[]'::jsonb or result->'entitlement'->>'planId'<>'go'
    or result->'entitlement'->>'teamLimit'<>'4' then raise exception 'membership';end if;
  payload:=jsonb_set(jsonb_set(payload,'{link,id}',to_jsonb(c)),'{link,code}',to_jsonb(c));
  qr:=jsonb_set(qr,'{linkedLinkId}',to_jsonb(c));
  result:=public.miyo_workspace('create',payload||jsonb_build_object('qr',qr));
  if result->'entitlement'->>'remainingMonth'<>'497' then raise exception 'shared count'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  if public.miyo_workspace()->'entitlement'->>'remainingDay'<>'47' then raise exception 'owner count';end if;
  update private.daily_usage set count=499 where subject_digest=a::text and scope='account_links' and utc_day=day;
  begin
    perform public.miyo_workspace('create',jsonb_set(payload,'{key}',to_jsonb(c)));
    raise exception 'monthly bypass';
  exception when others then if sqlerrm<>'MONTHLY_QUOTA' then raise;end if;end;
  perform public.miyo_team('remove','',invite);
  perform set_config('request.jwt.claim.sub',b::text,true);
  if public.miyo_workspace()->'entitlement'->>'planId'<>'free' then raise exception 'removal';end if;
  result:=public.miyo_workspace('redeem',jsonb_build_object('digest',b));
  if result->'entitlement'->>'teamLimit'<>'7' or result->'entitlement'->>'remainingMonth'<>'1000'
    or result->'entitlement'->>'remainingDay'<>'100' then raise exception 'pro'; end if;
  raise exception 'rollback_success';
exception when others then if sqlerrm<>'rollback_success' then raise;end if;end $$;
select true as passed;
