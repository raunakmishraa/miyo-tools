-- Seed plan definitions only (no fake users, links, or activation codes).
insert into public.plans (id, name, version, unlimited_links, daily_shared_limit, link_limit, qr_limit, term_days, active)
values
  ('free', 'Free', 1, false, 25, null, null, null, true),
  ('starter', 'Starter', 1, false, null, 500, 100, 30, false),
  ('business', 'Business', 1, true, null, null, 200, 30, false),
  ('enterprise', 'Enterprise', 1, true, null, null, null, 365, false)
on conflict (id) do update
  set name = excluded.name,
      unlimited_links = excluded.unlimited_links,
      daily_shared_limit = excluded.daily_shared_limit,
      link_limit = excluded.link_limit,
      qr_limit = excluded.qr_limit,
      term_days = excluded.term_days,
      active = excluded.active;
