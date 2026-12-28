-- Each account is a temporary fixture. No messages go to actual users.
do $$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  invitation uuid; reply uuid; result jsonb;
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous)
    select x,x||'@example.invalid',now(),false from unnest(array[a,b,c]) x;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.miyo_workspace();
  perform public.miyo_team('create','Test team');
  if public.miyo_team('invite','missing@example.invalid')->>'error' is distinct from 'NOT_REGISTERED'
    or jsonb_array_length(public.miyo_team()->'seats')<>0 then raise exception 'unknown address reserved a seat'; end if;
  result:=public.miyo_team('invite','  '||upper(b::text)||'@EXAMPLE.INVALID ');
  invitation:=(result->'seats'->0->>'id')::uuid;
  if invitation is null or public.miyo_team_unread() then raise exception 'sender state'; end if;
  perform set_config('request.jwt.claim.sub',c::text,true);
  perform public.miyo_workspace();
  if public.miyo_team_unread(array[invitation]) or public.miyo_team()->'invites'<>'[]'::jsonb then raise exception 'cross-account leak';end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.miyo_workspace();
  if not public.miyo_team_unread() or public.miyo_team()->'invites'->0->>'id' is distinct from invitation::text then raise exception 'not delivered';end if;
  if public.miyo_team_unread(array[invitation]) or jsonb_array_length(public.miyo_team()->'invites')<>1 then raise exception 'mark seen'; end if;
  perform public.miyo_team('decline','',invitation);
  perform set_config('request.jwt.claim.sub',a::text,true);
  result:=public.miyo_team();
  reply:=(result->'replies'->0->>'id')::uuid;
  if result->'seats'<>'[]'::jsonb or result->'replies'->0->>'outcome' is distinct from 'declined' or not public.miyo_team_unread() then raise exception 'decline';end if;
  if public.miyo_team_unread(array[reply]) then raise exception 'reply not cleared';end if;
  result:=public.miyo_team('invite',b||'@example.invalid');
  invitation:=(result->'seats'->0->>'id')::uuid;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.miyo_team('accept','',invitation);
  if public.miyo_team_unread() or private.plan_owner(b)<>a then raise exception 'acceptance'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  if not public.miyo_team_unread() then raise exception 'no acceptance reply'; end if;
  update private.team_replies set sent_at=now()-interval '8 days' where owner_id=a;
  if public.miyo_team_unread() then raise exception 'expired reply'; end if;
  perform public.miyo_team('invite',c||'@example.invalid');
  update private.team_seats set expires_at=now()-interval '1 day' where recipient_id=c;
  perform set_config('request.jwt.claim.sub',c::text,true);
  if public.miyo_team_unread() or public.miyo_team()->'invites'<>'[]'::jsonb then raise exception 'expired invite';end if;
  raise exception 'rollback_success';
exception when others then if sqlerrm<>'rollback_success' then raise;end if;end $$;
select true as passed;
