-- Validate saved styles at the same boundary as quota checks.
create function private.qr_lightness(hex_color text) returns double precision
language sql immutable strict set search_path='' as $$
  select sum(weight * case when c<=0.04045 then c/12.92 else power((c+0.055)/1.055,2.4) end)
  from (select weight,get_byte(decode(substr(hex_color,2),'hex'),i)/255.0 as c
    from (values (0,0.2126),(1,0.7152),(2,0.0722)) channel(i,weight)) rgb
$$;

create function private.validate_qr(q jsonb, basic boolean) returns void
language plpgsql set search_path='' as $$
declare
  fg text:=q#>>'{recipe,foregroundColor}';
  bg text:=q#>>'{recipe,backgroundColor}';
  dest text:=q->>'staticPayload';
begin
  if q is null then return; end if;
  if basic and (q->>'mode' is distinct from 'static' or q->>'linkedLinkId' is not null
    or upper(bg) is distinct from '#FFFFFF') then raise exception 'UPGRADE_QR'; end if;
  if fg is null or bg is null or fg !~ '^#[0-9a-fA-F]{6}$' or bg !~ '^#[0-9a-fA-F]{6}$'
    or q#>>'{recipe,errorCorrectionLevel}' is distinct from 'M'
    or q#>>'{recipe,marginModules}' is distinct from '4'
    then raise exception 'INVALID_COLORS'; end if;
  if (private.qr_lightness(bg)+0.05)/(private.qr_lightness(fg)+0.05)<4.5 then raise exception 'INVALID_COLORS'; end if;
  if q->>'mode'='static' and (dest is null or octet_length(dest)>1800 or dest ~ '[[:cntrl:][:space:]]'
    or not (dest ~* '^https?://[^/]' or dest ~ '^(tel|sms):[+]?[0-9]{3,15}$'
      or dest ~ '^mailto:[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,63}$'))
    then raise exception 'INVALID_URL'; end if;
end $$;
revoke all on function private.qr_lightness(text),private.validate_qr(jsonb,boolean) from public,anon,authenticated;

-- Preserve the workspace API and its existing security grants.
do $$
declare
  charge text:=pg_get_functiondef('private.charge_creation(uuid,text,date,integer,jsonb)'::regprocedure);
  workspace text:=pg_get_functiondef('public.miyo_workspace(text,jsonb)'::regprocedure);
  start_guard int:=strpos(charge,'  if ent->>''planId''=''free'' then');
  start_counter int:=strpos(charge,'    insert into private.daily_usage');
  old_check text:=$old$    if q->>'mode'='static' and (q->>'staticPayload' !~* '^https?://' or octet_length(q->>'staticPayload')>2048) then raise exception 'INVALID_URL'; end if;$old$;
begin
  if start_guard=0 or start_counter<=start_guard or strpos(workspace,old_check)=0 then
    raise exception 'Unexpected workspace definition';
  end if;
  execute left(charge,start_guard-1) || $new$  perform private.validate_qr(q,ent->>'planId'='free');
  if ent->>'planId'='free' then
$new$ || substr(charge,start_counter);
  execute replace(workspace,old_check,'    -- Static payload validated by private.charge_creation.');
end $$;
