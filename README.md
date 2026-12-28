# Miyo Tools — Release 1

Workspace for everyday business tasks by **Miyo Holding** (*Building Possibilities.*).

Release 1 ships exactly two tools:
- **URL Shortener** (`/tools/url-shortener`)
- **QR Generator** (`/tools/qr-generator`)

Deploy one site from the repository root with [Netlify](docs/DEPLOYMENT.md). Use Node 24.

## Structure

- `contracts/` — Shared TypeScript types, strict URL/alias validation, Base62 code generator, reserved words, plan definitions, and QR contrast checks.
- `src/` — React 19 + TypeScript + Vite + Tailwind CSS v4 frontend with self-hosted Inter Variable, theme-aware attached Miyo logo variants, local QR encoder (`qrcode` 1.5.4) + independent byte decoder (`jsqr` 1.4.0).
- `netlify/edge-functions/routes.ts` — Netlify Edge Function handling `/{code}` and legacy `/r/{code}` fast public redirects, health checks, and analytics. The root `netlify.toml` configures headers and the SPA fallback.
- `supabase/` — PostgreSQL migrations, RLS policies, atomic RPCs, plan seed, and SQL test checklist.
- `scripts/issue-code.mjs` — Audited operator script to generate 160-bit one-time activation codes (outputs SHA-256 digest SQL only).

## Local Development

```bash
npm install
npm run test
npm run typecheck
npm run build
npm run dev
```

Sign in with email and password or Google. New users can create an account and confirm their email. The app connects to the linked Supabase project even during local development. Use a separate project for isolated testing. See [Auth setup](SUPABASE_README.md) and [deployment](docs/DEPLOYMENT.md).

## Analytics

Apply migrations through 0012 on a fresh Supabase project. The Netlify Edge Function performs one indexed lookup per request, then hands off counting to waitUntil. HEAD and explicit prefetch requests skip counting. No destination cache can outlive a pause or deletion. Static hosting uses a best-effort keepalive request for counting. Run supabase/tests/redirects_and_admin.sql in the SQL editor to verify access and reuse with rollback-only fixtures.

Deleting a link frees the alias immediately, including when an administrator sets its status to deleted in Supabase. Old plain URLs can open the next owner's destination. QR markers tied to a retained recipe for a different link are rejected.

The dashboard at /app/admin accepts the Supabase Auth app_metadata.role value admin or a verified Google identity whose primary email matches a row in private.admin_google_accounts. Assign this only through trusted server-side administration to a verified account, then sign in again. The database checks the current role and suspension on every request. User-editable metadata cannot grant access.

Open /app/analytics to filter by alias. Totals cover retained links from the start of collection. On paid plans, growth compares clicks on the last seven UTC dates including today with the preceding seven. Newly rendered dynamic QR codes carry a qr query parameter identifying their saved recipe. Visits to that URL are counted as scans instead of clicks while the recipe exists. Old printed codes without a marker and shared plain links count as clicks. These are request counts, not unique people or verified camera events. Static QR codes go straight to their destinations. No visitor identifiers are stored by analytics.

## Individual subscriptions and teams

Use `npm run issue-code -- --plan go --months 3 --issuer ops` to generate a code and its SQL. Run the SQL in the Supabase editor before privately sharing the code. All paid plans support 1, 3, 6 and 12 calendar months. Redeem on /plans or in Settings. This is manual activation without checkout or auto-renewal. Use `starter` for Business Starter and `business` for Business Pro. Custom is unavailable.

Business Starter shares 1,500 creations daily and 10,000 monthly with up to 15 invited members. Business Pro allows 25 members and unlimited links, with the same limits applied only to QR codes. Both support branded QR codes. Open /app/campaigns to group personal links, review combined lifetime totals and manage extra aliases. Each additional alias uses one Starter creation. All aliases follow the primary destination and status. Deleting a link releases all its aliases. Downgrading keeps existing redirects working. Campaign ideas use the browser LanguageModel API when installed and templates otherwise. Priority support opens a pre-addressed email for manual handling.

Free allows 25 daily per IP and 250 per calendar month. Go allows 50 daily and 500 monthly. Pro allows 100 daily and 1,000 monthly. Days and months follow UTC. One saved link or QR uses one unit. Creating both costs two. Free allows custom aliases, static QR with a custom foreground on white and per-link totals. Go and Pro add weekly growth, custom backgrounds and dynamic QR. Existing QR records remain downloadable.

At /app/teams, each owner can create one team with 2, 4 or 7 additional people respectively. Pending invitations reserve seats for seven days. Invitations require a verified Miyo Tools account and are bound to its user ID. Ask new members to register before inviting them. No outbound mail is required. Each team owner can make 30 address lookups per hour. Owners see acceptance and decline responses in Teams for seven days. Visible tabs check for updates every 45 seconds and on return to the tab. Teams marks only displayed items as read. Reading an invitation clears the dot without consuming the invitation. Members keep separate data and inherit the owner's plan. Owner and members draw from the same monthly pool and paid daily pool. Free daily IP limits still apply across accounts. Leaving does not refund usage. After expiry, the earliest accepted members retain seats up to the new limit. Remaining members use Free until seats become available. Members must leave before redeeming their own plan.

Run supabase/tests/rls_and_quota.sql and supabase/tests/team_inbox.sql in the SQL editor for rollback-only privilege and quota tests.

### Admin user management

Open /app/admin and choose User management. Search by name, email or user ID. The directory loads 20 accounts per page. Manage shows the member's own creations from creation records and the subscription's shared counters separately. Free daily limits apply per IP, so the dashboard shows the policy without attempting to attribute a shared network balance to a single user.

Admins can grant any active paid plan directly for 1, 3, 6 or 12 calendar months. Selecting the existing plan extends its expiry. Switching plans starts a new term immediately and replaces any unused time. Selecting Free revokes paid access immediately. Changes preserve usage counters, require confirmation and write to private.audit_logs. For team members use Find team owner. A downgrade keeps seats in acceptance order. Open sessions may need a refresh to show new controls. The database checks current entitlements on creation.

Run supabase/tests/admin_users.sql for rollback-only tests of directory access, grants, extensions, replacements, team inheritance and revocation.
