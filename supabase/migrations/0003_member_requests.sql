create function public.miyo_report(code text,reason text,note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare ref uuid;
begin
 if code !~ '^[0-9A-Za-z_-]{3,48}$' then raise exception 'INVALID'; end if;
 if (select count(*) from public.abuse_reports where target_code=code and created_at>now()-interval '1 hour')>=10 then raise exception 'RATE_LIMIT'; end if;
 insert into public.abuse_reports(target_code,reason,note) values(code,reason,note) returning id into ref;
 return ref;
end $$;
revoke all on function public.miyo_report(text,text,text) from public;
grant execute on function public.miyo_report(text,text,text) to anon,authenticated;

-- Requests require manual completion by a project operator.
create function public.miyo_request_deletion()
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set suspended_at=now() where id=auth.uid() and suspended_at is null;
 if not found then raise exception 'UNAUTHORIZED'; end if;
 insert into private.audit_logs(actor,action,target) values(auth.uid()::text,'account_deletion_requested',auth.uid()::text);
end $$;
revoke all on function public.miyo_request_deletion() from public,anon;
grant execute on function public.miyo_request_deletion() to authenticated;
