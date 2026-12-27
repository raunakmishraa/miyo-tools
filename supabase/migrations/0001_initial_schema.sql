-- Miyo Tools Release 1 — Initial PostgreSQL Schema, RLS & Transactional RPCs
-- All timestamps are UTC (timestamptz). Exposed tables enforce row-level security.
-- Mutations that enforce quotas, sessions, activation codes, or role changes live
-- inside SECURITY DEFINER functions with explicit search_path and revoked PUBLIC exec.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Profiles & Tenancy
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  suspended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner')),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (workspace_id, user_id),
  unique (user_id) -- Release 1: one personal workspace per member
);

-- ---------------------------------------------------------------------------
-- Private Sessions (never exposed to browser PostgREST queries)
-- ---------------------------------------------------------------------------
create table if not exists private.sessions (
  id_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  encrypted_access_token text not null,
  encrypted_refresh_token text not null,
  refresh_version integer not null default 1,
  csrf_token text not null,
  last_auth_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists idx_private_sessions_user on private.sessions(user_id);
create index if not exists idx_private_sessions_expiry on private.sessions(expires_at);

-- ---------------------------------------------------------------------------
-- Plans, Subscriptions & One-Time Activation Codes
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  id text primary key check (id in ('free', 'starter', 'business', 'enterprise')),
  name text not null,
  version integer not null default 1,
  unlimited_links boolean not null default false,
  daily_shared_limit integer, -- Used by Free (5 per IP per UTC day)
  link_limit integer,         -- Nullable when unlimited_links = true
  qr_limit integer,           -- Explicit cap required before commercial sale
  term_days integer,          -- 30 for monthly Business codes
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.plans(id),
  link_limit_override integer,
  qr_limit_override integer,
  effective_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  check (expires_at > effective_at)
);
create index if not exists idx_subscriptions_active_user
  on public.subscriptions(user_id, expires_at desc)
  where revoked_at is null;

create table if not exists private.activation_codes (
  code_digest text primary key, -- SHA-256 hex digest of >=128-bit random plaintext code
  plan_id text not null references public.plans(id),
  term_days integer not null check (term_days between 1 and 3660),
  qr_limit_override integer,
  link_limit_override integer,
  issued_by text not null,
  issued_at timestamptz not null default timezone('utc', now()),
  redeemed_by uuid references public.profiles(id) on delete set null,
  redeemed_at timestamptz,
  revoked_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Short Links (with global case-sensitive codes and non-reusable tombstones)
-- ---------------------------------------------------------------------------
create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete set null,
  code text not null,
  title text not null default '' check (char_length(title) <= 100),
  destination text, -- Null for deleted tombstones
  hostname text,
  status text not null default 'active'
    check (status in ('active', 'paused', 'blocked', 'deleted')),
  archived_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_links_code unique (code),
  constraint uq_links_workspace_id unique (workspace_id, id),
  constraint chk_links_destination_required
    check (status = 'deleted' or (destination is not null and octet_length(destination) <= 2048))
);
create index if not exists idx_links_workspace_created
  on public.links(workspace_id, created_at desc, id desc);
create index if not exists idx_links_code_active
  on public.links(code, status) include (destination);

-- ---------------------------------------------------------------------------
-- QR Codes (recipe only, no image blobs; same-workspace FK to links)
-- ---------------------------------------------------------------------------
create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete set null,
  title text not null default '' check (char_length(title) <= 100),
  mode text not null check (mode in ('static', 'dynamic')),
  static_payload text,
  linked_link_id uuid,
  hostname text not null,
  recipe jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_qr_payload_or_link check (
    (mode = 'static' and static_payload is not null and linked_link_id is null) or
    (mode = 'dynamic' and linked_link_id is not null and static_payload is null)
  ),
  constraint fk_qr_same_workspace_link
    foreign key (workspace_id, linked_link_id)
    references public.links(workspace_id, id)
    on delete restrict
);
create index if not exists idx_qr_workspace_created
  on public.qr_codes(workspace_id, created_at desc, id desc);
create index if not exists idx_qr_linked_link
  on public.qr_codes(linked_link_id)
  where linked_link_id is not null;

-- ---------------------------------------------------------------------------
-- Quota Counters & Idempotency Records (private schema only)
-- ---------------------------------------------------------------------------
create table if not exists private.daily_usage (
  utc_day date not null,
  scope text not null check (scope in ('ip_shared', 'account_links', 'account_qr')),
  subject_digest text not null,
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (utc_day, scope, subject_digest)
);

create table if not exists private.creation_requests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  payload_hash text not null,
  resource_type text not null check (resource_type in ('link', 'qr')),
  response_json jsonb not null,
  cost_units integer not null check (cost_units in (1, 2)),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, idempotency_key)
);
create index if not exists idx_creation_requests_age on private.creation_requests(created_at);

-- ---------------------------------------------------------------------------
-- Safety, Abuse Reports & Append-Only Operator Audit Logs
-- ---------------------------------------------------------------------------
create table if not exists public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  target_code text not null,
  reason text not null check (reason in ('phishing', 'malware', 'spam', 'impersonation', 'illegal_content', 'other')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'blocked', 'dismissed')),
  resolution_note text,
  created_at timestamptz not null default timezone('utc', now()),
  resolved_at timestamptz
);
create index if not exists idx_abuse_reports_status on public.abuse_reports(status, created_at desc);

create table if not exists private.audit_logs (
  id bigserial primary key,
  actor text not null,
  action text not null,
  target text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

-- ---------------------------------------------------------------------------
-- Row-Level Security (Strict Workspace Isolation)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.links enable row level security;
alter table public.qr_codes enable row level security;
alter table public.abuse_reports enable row level security;

-- Public can read active plan metadata only
create policy "plans_select_public" on public.plans
  for select using (active = true);

-- Members can read only their own profile
create policy "profiles_select_self" on public.profiles
  for select using (auth.uid() = id);

-- Members can read only their own membership and workspace
create policy "workspace_members_select_self" on public.workspace_members
  for select using (auth.uid() = user_id);

create policy "workspaces_select_member" on public.workspaces
  for select using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspaces.id and wm.user_id = auth.uid()
    )
  );

create policy "subscriptions_select_self" on public.subscriptions
  for select using (auth.uid() = user_id);

-- Links & QR: read-only via RLS for workspace owner; writes go through Worker RPCs
create policy "links_select_owner" on public.links
  for select using (
    status <> 'deleted' and exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = links.workspace_id and wm.user_id = auth.uid()
    )
  );

create policy "qr_codes_select_owner" on public.qr_codes
  for select using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = qr_codes.workspace_id and wm.user_id = auth.uid()
    )
  );

-- No direct client policies on abuse_reports (service_role only)

-- ---------------------------------------------------------------------------
-- Transactional RPCs (service_role only, fixed search_path)
-- ---------------------------------------------------------------------------
create or replace function private.ensure_personal_workspace(
  p_user_id uuid,
  p_email text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_workspace_id uuid;
begin
  insert into public.profiles (id, email, display_name)
  values (p_user_id, p_email, coalesce(nullif(trim(p_display_name), ''), 'Miyo Member'))
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(nullif(trim(excluded.display_name), ''), profiles.display_name),
        updated_at = timezone('utc', now());

  select workspace_id into v_workspace_id
  from public.workspace_members
  where user_id = p_user_id
  limit 1;

  if v_workspace_id is null then
    insert into public.workspaces (name)
    values ('Personal workspace')
    returning id into v_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, p_user_id, 'owner');
  end if;

  return v_workspace_id;
end;
$$;

revoke all on function private.ensure_personal_workspace(uuid, text, text) from public, anon, authenticated;
grant execute on function private.ensure_personal_workspace(uuid, text, text) to service_role;

create or replace function private.resolve_entitlement(
  p_user_id uuid,
  p_ip_digest text,
  p_utc_day date
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_sub record;
  v_used_shared integer := 0;
  v_used_links integer := 0;
  v_used_qr integer := 0;
  v_qr_limit integer;
  v_link_limit integer;
  v_reset timestamptz := (p_utc_day + 1)::timestamptz;
begin
  select s.plan_id, s.expires_at, s.link_limit_override, s.qr_limit_override,
         p.name as plan_name, p.unlimited_links, p.link_limit, p.qr_limit
  into v_sub
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.user_id = p_user_id
    and s.revoked_at is null
    and s.effective_at <= timezone('utc', now())
    and s.expires_at > timezone('utc', now())
  order by s.expires_at desc
  limit 1;

  if found then
    select coalesce(count, 0) into v_used_links
    from private.daily_usage
    where utc_day = p_utc_day and scope = 'account_links' and subject_digest = p_user_id::text;

    select coalesce(count, 0) into v_used_qr
    from private.daily_usage
    where utc_day = p_utc_day and scope = 'account_qr' and subject_digest = p_user_id::text;

    v_link_limit := coalesce(v_sub.link_limit_override, v_sub.link_limit);
    v_qr_limit := coalesce(v_sub.qr_limit_override, v_sub.qr_limit);

    return jsonb_build_object(
      'planId', v_sub.plan_id,
      'planName', v_sub.plan_name,
      'unlimitedLinks', v_sub.unlimited_links and v_link_limit is null,
      'remainingShared', null,
      'sharedLimit', null,
      'remainingLinks', case when v_sub.unlimited_links and v_link_limit is null then null else greatest(0, coalesce(v_link_limit, 0) - v_used_links) end,
      'linkLimit', v_link_limit,
      'remainingQr', case when v_qr_limit is null then null else greatest(0, v_qr_limit - v_used_qr) end,
      'qrLimit', v_qr_limit,
      'usedToday', v_used_links + v_used_qr,
      'usedTodayLinks', v_used_links,
      'usedTodayQr', v_used_qr,
      'scope', 'account_term',
      'resetsAtUtc', v_reset,
      'expiresAtUtc', v_sub.expires_at
    );
  end if;

  select coalesce(count, 0) into v_used_shared
  from private.daily_usage
  where utc_day = p_utc_day and scope = 'ip_shared' and subject_digest = p_ip_digest;

  return jsonb_build_object(
    'planId', 'free',
    'planName', 'Free',
    'unlimitedLinks', false,
    'remainingShared', greatest(0, 5 - v_used_shared),
    'sharedLimit', 5,
    'remainingLinks', null,
    'linkLimit', null,
    'remainingQr', null,
    'qrLimit', null,
    'usedToday', v_used_shared,
    'usedTodayLinks', 0,
    'usedTodayQr', 0,
    'scope', 'ip_utc_day',
    'resetsAtUtc', v_reset,
    'expiresAtUtc', null
  );
end;
$$;

revoke all on function private.resolve_entitlement(uuid, text, date) from public, anon, authenticated;
grant execute on function private.resolve_entitlement(uuid, text, date) to service_role;

-- Atomic creation of a short link with idempotency and shared/plan quota enforcement
create or replace function private.create_link_atomic(
  p_user_id uuid,
  p_workspace_id uuid,
  p_ip_digest text,
  p_utc_day date,
  p_idempotency_key text,
  p_payload_hash text,
  p_code text,
  p_title text,
  p_destination text,
  p_hostname text,
  p_public_origin text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_existing private.creation_requests%rowtype;
  v_suspended timestamptz;
  v_member boolean;
  v_ent jsonb;
  v_link public.links%rowtype;
  v_current_count integer;
  v_response jsonb;
begin
  select suspended_at into v_suspended from public.profiles where id = p_user_id;
  if v_suspended is not null then
    raise exception 'ACCOUNT_SUSPENDED';
  end if;

  select exists(
    select 1 from public.workspace_members
    where workspace_id = p_workspace_id and user_id = p_user_id
  ) into v_member;
  if not v_member then
    raise exception 'FORBIDDEN';
  end if;

  -- Idempotency check
  select * into v_existing
  from private.creation_requests
  where user_id = p_user_id and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.payload_hash <> p_payload_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing.response_json;
  end if;

  v_ent := private.resolve_entitlement(p_user_id, p_ip_digest, p_utc_day);

  if (v_ent->>'scope') = 'ip_utc_day' then
    insert into private.daily_usage (utc_day, scope, subject_digest, count)
    values (p_utc_day, 'ip_shared', p_ip_digest, 0)
    on conflict (utc_day, scope, subject_digest) do nothing;

    select count into v_current_count
    from private.daily_usage
    where utc_day = p_utc_day and scope = 'ip_shared' and subject_digest = p_ip_digest
    for update;

    if v_current_count + 1 > 5 then
      raise exception 'QUOTA_EXCEEDED';
    end if;

    update private.daily_usage
    set count = count + 1, updated_at = timezone('utc', now())
    where utc_day = p_utc_day and scope = 'ip_shared' and subject_digest = p_ip_digest;
  elsif not coalesce((v_ent->>'unlimitedLinks')::boolean, false) then
    if (v_ent->>'remainingLinks')::integer < 1 then
      raise exception 'QUOTA_EXCEEDED';
    end if;
    insert into private.daily_usage (utc_day, scope, subject_digest, count)
    values (p_utc_day, 'account_links', p_user_id::text, 1)
    on conflict (utc_day, scope, subject_digest) do update
      set count = private.daily_usage.count + 1, updated_at = timezone('utc', now());
  end if;

  insert into public.links (workspace_id, creator_id, code, title, destination, hostname, status)
  values (p_workspace_id, p_user_id, p_code, coalesce(p_title, ''), p_destination, p_hostname, 'active')
  returning * into v_link;

  v_ent := private.resolve_entitlement(p_user_id, p_ip_digest, p_utc_day);

  v_response := jsonb_build_object(
    'link', jsonb_build_object(
      'id', v_link.id,
      'workspaceId', v_link.workspace_id,
      'code', v_link.code,
      'shortUrl', rtrim(p_public_origin, '/') || '/r/' || v_link.code,
      'title', v_link.title,
      'destination', v_link.destination,
      'hostname', v_link.hostname,
      'status', v_link.status,
      'archivedAt', v_link.archived_at,
      'linkedQrCount', 0,
      'createdAt', v_link.created_at,
      'updatedAt', v_link.updated_at,
      'version', v_link.version
    ),
    'charge', 1,
    'entitlement', v_ent
  );

  insert into private.creation_requests (user_id, idempotency_key, payload_hash, resource_type, response_json, cost_units)
  values (p_user_id, p_idempotency_key, p_payload_hash, 'link', v_response, 1);

  return v_response;
end;
$$;

revoke all on function private.create_link_atomic(uuid, uuid, text, date, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function private.create_link_atomic(uuid, uuid, text, date, text, text, text, text, text, text, text) to service_role;

-- Atomic redemption of a single-use activation code
create or replace function private.redeem_activation_code(
  p_user_id uuid,
  p_code_digest text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_code private.activation_codes%rowtype;
  v_active_sub_id uuid;
  v_sub public.subscriptions%rowtype;
begin
  select id into v_active_sub_id
  from public.subscriptions
  where user_id = p_user_id
    and revoked_at is null
    and expires_at > timezone('utc', now())
  limit 1;

  if v_active_sub_id is not null then
    raise exception 'ACTIVE_TERM_EXISTS';
  end if;

  select * into v_code
  from private.activation_codes
  where code_digest = p_code_digest
  for update;

  if not found or v_code.revoked_at is not null or v_code.redeemed_at is not null then
    raise exception 'INVALID_CODE';
  end if;

  update private.activation_codes
  set redeemed_by = p_user_id, redeemed_at = timezone('utc', now())
  where code_digest = p_code_digest;

  insert into public.subscriptions (
    user_id, plan_id, link_limit_override, qr_limit_override, effective_at, expires_at
  )
  values (
    p_user_id,
    v_code.plan_id,
    v_code.link_limit_override,
    v_code.qr_limit_override,
    timezone('utc', now()),
    timezone('utc', now()) + make_interval(days => v_code.term_days)
  )
  returning * into v_sub;

  insert into private.audit_logs (actor, action, target, details)
  values (
    p_user_id::text,
    'activation_code.redeem',
    v_sub.id::text,
    jsonb_build_object('plan_id', v_code.plan_id, 'term_days', v_code.term_days)
  );

  return jsonb_build_object(
    'subscriptionId', v_sub.id,
    'planId', v_sub.plan_id,
    'effectiveAt', v_sub.effective_at,
    'expiresAt', v_sub.expires_at
  );
end;
$$;

revoke all on function private.redeem_activation_code(uuid, text) from public, anon, authenticated;
grant execute on function private.redeem_activation_code(uuid, text) to service_role;
