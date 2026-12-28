-- Seed plan definitions only (no fake users, links, or activation codes).
insert into public.plans (id, name, version, unlimited_links, daily_shared_limit, link_limit, qr_limit, term_days, active)
values
  ('free', 'Free', 1, false, 25, null, null, null, true)
on conflict (id) do nothing;
