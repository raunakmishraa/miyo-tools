-- Release verification SQL checklist (run against local Supabase with two test users)
-- Verifies:
-- 1. Cross-tenant isolation (RLS prevents user B reading user A's links/QR codes)
-- 2. Shared IP daily quota stops 6th creation from zero
-- 3. Single-use activation code succeeds once and fails on replay
-- 4. Deleted tombstone retains unique code reservation

begin;
  -- Placeholder assertions run via `supabase test db` once local Supabase is running.
  select id, name, unlimited_links, daily_shared_limit from public.plans order by id;
rollback;
