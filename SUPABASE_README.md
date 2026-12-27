# Miyo Tools — Supabase Setup Guide (`SUPABASE_README.md`)

Complete step-by-step checklist for connecting **Miyo Tools Release 1** to **Supabase Auth (Google OAuth)** and **Supabase PostgreSQL**, including exact file paths for every migration, environment variable, and secret.

---

## Architecture Recap (Why the Browser Never Holds Secret Keys)

```text
Browser (apps/web)
  ├─ Static assets (HTML, JS, CSS, logos, Inter font) ── Cloudflare Static Assets
  ├─ GET /r/{code} ───────────────────────────────────── Worker → Supabase REST (service_role) → 302 Location
  ├─ GET /auth/google & /auth/callback ───────────────── Worker → Supabase Auth / Google OAuth
  └─ /api/v1/* ───────────────────────────────────────── Worker → Postgres SECURITY DEFINER RPCs
```

- **Never** put `SUPABASE_SECRET_KEY`, `SESSION_ENCRYPTION_KEY`, `QUOTA_HMAC_KEY`, or `CSRF_SECRET` in `apps/web/`, in any `VITE_*` variable, or in git.
- All secrets live **only** in `.dev.vars` (local, git-ignored) and **Cloudflare Worker secrets** (production via `wrangler secret put`).

---

## Quick File & Path Reference

| What | Exact path in this repo | Where it runs |
|---|---|---|
| Database schema, RLS & atomic RPCs | `supabase/migrations/0001_initial_schema.sql` | Supabase SQL Editor / CLI |
| Plan seed data (`free`, `starter`, `business`, `enterprise`) | `supabase/seed.sql` | Supabase SQL Editor / CLI |
| SQL verification checklist | `supabase/tests/rls_and_quota.sql` | Supabase SQL Editor / CLI |
| Local env template (copy to `.dev.vars`) | `.dev.vars.example` | Reference only (committed) |
| Local secrets file (**create this, git-ignored**) | `.dev.vars` | `wrangler dev` (local Worker) |
| Worker config & public vars | `wrangler.jsonc` | Cloudflare Workers deploy |
| Worker redirect handler (`/r/{code}`) | `apps/worker/src/redirect/handler.ts` | Cloudflare Worker |
| Worker OAuth handler (`/auth/*`) | `apps/worker/src/auth/handler.ts` | Cloudflare Worker |
| Worker API handler (`/api/v1/*`) | `apps/worker/src/api/handler.ts` | Cloudflare Worker |
| Worker bindings TypeScript interface | `apps/worker/src/types.ts` | Cloudflare Worker |
| Operator one-time activation code generator | `scripts/issue-code.mjs` | Operator terminal only |
| Frontend local preview fallback store | `apps/web/src/shared/apiClient.ts` | Browser (until backend live) |

---

## Step 1 — Create Your Supabase Project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Choose a name (e.g., `miyo-tools-prod`) and a **region closest to your pilot audience** (e.g., Mumbai `ap-south-1` or Singapore `ap-southeast-1`).
3. Keep the **Free** plan (500 MB database, 5 GB egress, 50,000 MAU — note Free projects auto-pause after 7 days of inactivity, which pauses `/r/{code}` redirects).
4. Generate and save your **Database Password** in a password manager (you only need it for direct Postgres / CLI migrations).
5. Wait until the project finishes provisioning.

---

## Step 2 — Gather Your Supabase URL & Keys

In Supabase Dashboard → **Project Settings** → **API** (or **API Keys**):

| Supabase Dashboard value | Env / Secret name in Miyo Tools | Secret? |
|---|---|---|
| **Project URL** (`https://<ref>.supabase.co`) | `SUPABASE_URL` | No (public config) |
| **Publishable key** (`sb_publishable_...` or legacy `anon`) | `SUPABASE_PUBLISHABLE_KEY` | No (public config) |
| **Secret key** (`sb_secret_...` or legacy `service_role`) | `SUPABASE_SECRET_KEY` | **YES — Worker secret only** |

Also note your **Project Reference ID** (`<ref>` in `https://<ref>.supabase.co`) if using the Supabase CLI.

---

## Step 3 — Run Database Migrations & Seed Plans

You can use **either** the Supabase SQL Editor (no CLI required) **or** the Supabase CLI.

### Option A — Supabase Dashboard SQL Editor (Fastest)
1. Open **SQL Editor** → **New query**.
2. Copy the full contents of **`supabase/migrations/0001_initial_schema.sql`** and click **Run**.
   - Creates `private` schema (revoked from `public`, `anon`, `authenticated`).
   - Creates tables: `profiles`, `workspaces`, `workspace_members`, `private.sessions`, `plans`, `subscriptions`, `private.activation_codes`, `links`, `qr_codes`, `private.daily_usage`, `private.creation_requests`, `abuse_reports`, `private.audit_logs`.
   - Enables Row-Level Security (RLS) on all exposed tables.
   - Creates `SECURITY DEFINER` RPCs: `private.ensure_personal_workspace`, `private.resolve_entitlement`, `private.create_link_atomic`, `private.redeem_activation_code`.
3. Open another **New query**, copy **`supabase/seed.sql`**, and click **Run**.
   - Seeds the 4 plans: `free`, `starter`, `business`, `enterprise`.
4. Verify by running **`supabase/tests/rls_and_quota.sql`** (or `select * from public.plans order by id;`). You should see 4 rows (`business`, `enterprise`, `free`, `starter`).

> **Note:** If you already ran an earlier version of `0001_initial_schema.sql` before `starter` was added, run:
> ```sql
> alter table public.plans drop constraint if exists plans_id_check;
> alter table public.plans add constraint plans_id_check
>   check (id in ('free', 'starter', 'business', 'enterprise'));
> ```
> Then re-run `supabase/seed.sql`.

### Option B — Supabase CLI
```bash
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>
npx supabase db push
```
Then run `supabase/seed.sql` against the linked database (or via SQL Editor).

---

## Step 4 — Verify Schema Exposure Settings

In Supabase Dashboard → **Project Settings** → **API** → **Data API**:
- **Exposed schemas:** Keep `public` only. **Do NOT expose `private`.**
- Confirm `links`, `qr_codes`, `profiles`, `workspaces`, `workspace_members`, `subscriptions`, `plans`, and `abuse_reports` all show **RLS enabled** under **Database → Tables**.

---

## Step 5 — Set Up Google OAuth

Release 1 uses Google OAuth only (no email/password form, because default Supabase SMTP restricts recipients and rates).

### 5a. Create Google OAuth Credentials
1. Go to [https://console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials).
2. Configure **OAuth consent screen** (External, Basic scopes only: `openid`, `email`, `profile`).
3. Click **Create Credentials → OAuth client ID → Web application**.
4. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173` (local dev)
   - `http://127.0.0.1:8787` (local `wrangler dev`)
   - `https://<your-worker>.workers.dev` (production origin)
5. Under **Authorized redirect URIs**, add your **Supabase Auth callback URL**:
   - `https://<YOUR_PROJECT_REF>.supabase.co/auth/v1/callback`
6. Save and copy your **Google Client ID** and **Google Client Secret**.

### 5b. Enable Google Provider in Supabase
1. Supabase Dashboard → **Authentication → Providers → Google**.
2. Toggle **Enable Sign in with Google** ON.
3. Paste your **Client ID** and **Client Secret** from Google Cloud Console.
4. Click **Save**.

### 5c. Configure Redirect Allowlist in Supabase
Supabase Dashboard → **Authentication → URL Configuration**:
- **Site URL:** `https://<your-worker>.workers.dev` (or `http://localhost:5173` while testing locally)
- **Redirect URLs (exact allowlist):**
  - `http://localhost:5173/auth/callback`
  - `http://127.0.0.1:8787/auth/callback`
  - `https://<your-worker>.workers.dev/auth/callback`

---

## Step 6 — Generate & Configure Environment Variables and Secrets

### 6a. Generate Random App Secrets (Run Locally in Terminal)
Run Node.js to generate strong random values (do **not** commit these outputs):

```bash
node -e "console.log('SESSION_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('base64'))"
node -e "console.log('QUOTA_HMAC_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('CSRF_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

### 6b. Local Worker Development — `.dev.vars`
Copy `.dev.vars.example` to `.dev.vars` at the repo root (`d:\Innovation\Miyo Projects\Miyo-tools\.dev.vars`, already in `.gitignore`):

```env
# Public configuration (non-secret)
PUBLIC_ORIGIN=http://127.0.0.1:8787
SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPPORT_CONTACT=support@miyoholding.example

# Worker secrets
SUPABASE_SECRET_KEY=sb_secret_...
SESSION_ENCRYPTION_KEY=<generated_base64_32_bytes>
QUOTA_HMAC_KEY=<generated_hex_32_bytes>
CSRF_SECRET=<generated_hex_32_bytes>
```

### 6c. Production Public Config — `wrangler.jsonc`
Update the non-secret `"vars"` block inside **`wrangler.jsonc`**:

```jsonc
"vars": {
  "PUBLIC_ORIGIN": "https://<your-worker>.workers.dev",
  "SUPABASE_URL": "https://<YOUR_PROJECT_REF>.supabase.co",
  "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_...",
  "SUPPORT_CONTACT": "your-real-support-email@domain.com"
}
```

> Also update `SUPPORT_FALLBACK_EMAIL` in `packages/contracts/src/plans.ts` to match your real support email.

### 6d. Production Secrets — Cloudflare Workers
Run each command from the repo root (`d:\Innovation\Miyo Projects\Miyo-tools`) after logging in with `npx wrangler login`:

```bash
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler secret put SESSION_ENCRYPTION_KEY
npx wrangler secret put QUOTA_HMAC_KEY
npx wrangler secret put CSRF_SECRET
```

Paste each secret value when prompted. Cloudflare encrypts and binds them to `env.*` inside `apps/worker/src/types.ts`.

### Summary Table: Every Variable & Exact Destination

| Name | Local path | Production location | Notes |
|---|---|---|---|
| `PUBLIC_ORIGIN` | `.dev.vars` | `wrangler.jsonc` → `vars` | Never derive from incoming `Host` header |
| `SUPABASE_URL` | `.dev.vars` | `wrangler.jsonc` → `vars` | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `.dev.vars` | `wrangler.jsonc` → `vars` | Public key only |
| `SUPPORT_CONTACT` | `.dev.vars` | `wrangler.jsonc` → `vars` | Also update `packages/contracts/src/plans.ts` |
| `SUPABASE_SECRET_KEY` | `.dev.vars` | `wrangler secret put` | **SECRET** — Worker only |
| `SESSION_ENCRYPTION_KEY` | `.dev.vars` | `wrangler secret put` | **SECRET** — 32-byte base64 |
| `QUOTA_HMAC_KEY` | `.dev.vars` | `wrangler secret put` | **SECRET** — 32-byte hex |
| `CSRF_SECRET` | `.dev.vars` | `wrangler secret put` | **SECRET** — 32-byte hex |

---

## Step 7 — Remaining Worker Wiring Before Full Production Launch

The Worker currently includes:
- Complete `/r/{code}` fast public redirect lookup against Supabase `links` (`apps/worker/src/redirect/handler.ts`).
- Complete `/api/v1/reports` insertion into `abuse_reports` (`apps/worker/src/api/handler.ts`).
- Complete `/api/v1/health` probe and `/auth/google` redirect kickoff (`apps/worker/src/auth/handler.ts`).

To switch the browser from **Local preview workspace** to live Supabase persistence for all member routes, finish wiring these server handlers in `apps/worker/src/`:
1. **`apps/worker/src/auth/handler.ts` (`/auth/callback`):** Exchange the OAuth `code` with Supabase Auth, call `private.ensure_personal_workspace`, encrypt tokens with `SESSION_ENCRYPTION_KEY`, insert into `private.sessions`, and set the `Secure; HttpOnly; SameSite=Lax` `miyo_session` cookie.
2. **`apps/worker/src/api/handler.ts`:** Add authenticated handlers for `GET /me`, `GET/POST /links`, `GET/PATCH/DELETE /links/{id}`, `GET/POST /qr`, `GET/PATCH/DELETE /qr/{id}`, `POST /plans/redeem`, and `DELETE /account` calling the RPCs in `0001_initial_schema.sql` (note: expose a thin `public` or RPC wrapper only to `service_role` if calling via PostgREST `/rest/v1/rpc/...`).
3. **`apps/web/src/shared/apiClient.ts`:** Point browser requests to `/api/v1/*` with `X-CSRF-Token` header and keep the local preview adapter strictly behind dev-only mode.

---

## Step 8 — Build, Test & Deploy

```bash
npm install
npm run test
npm run typecheck
npm run build
npx wrangler deploy
```

To test the Worker locally against your built frontend:
```bash
npm run build
npx wrangler dev
```

Verify the health endpoint returns `"configured": true`:
```text
GET http://127.0.0.1:8787/api/v1/health
```

---

## Step 9 — Issuing One-Time Plan Activation Codes (Operator Only)

Generate a cryptographically random code (`starter`, `business`, or `enterprise`):

```bash
node scripts/issue-code.mjs --plan starter --days 30 --qr-limit 100 --issuer ops-name
node scripts/issue-code.mjs --plan business --days 30 --qr-limit 200 --issuer ops-name
node scripts/issue-code.mjs --plan enterprise --days 365 --issuer ops-name
```

1. Deliver the **Plaintext** code securely to the member (shown once — never commit or log it).
2. Run the printed **SQL INSERT** (contains SHA-256 digest only) in Supabase **SQL Editor**.

---

## Verification Checklist Before Sharing Printed Links

- [ ] `select * from public.plans;` returns `free`, `starter`, `business`, `enterprise`.
- [ ] All `public.*` tables except `plans` block anonymous reads via RLS.
- [ ] `private` schema is NOT exposed in Supabase Data API settings.
- [ ] Two real Google accounts cannot read or modify each other's links or QR codes.
- [ ] `GET /r/<valid-code>` returns HTTP `302` with exact `Location` and `Cache-Control: no-store` while signed out.
- [ ] `GET /r/<deleted-code>` returns HTTP `410` (tombstone retained).
- [ ] `GET /r/<paused-code>` returns neutral unavailable page with Report link (no destination leaked).
- [ ] `GET /r/<unknown-code>` returns HTTP `404`.
- [ ] Free quota blocks the 6th creation per IP per UTC day; retries with the same idempotency key do not double-charge.
- [ ] Single-use activation code succeeds once and fails on second redemption.
- [ ] Daily encrypted database backup configured (remember Supabase Free auto-pauses after 7 days of inactivity).

---

## Common Troubleshooting

| Symptom | Cause & Fix |
|---|---|
| `GET /r/{code}` returns `503 Service temporarily unavailable` | `SUPABASE_URL` or `SUPABASE_SECRET_KEY` missing in `.dev.vars` or Cloudflare secrets (`wrangler secret list`). |
| `401 Unauthorized` on Supabase REST calls | Check you used the **Secret key** (`sb_secret_...` / `service_role`) for `SUPABASE_SECRET_KEY`, not the publishable/anon key. |
| Google OAuth `redirect_uri_mismatch` | Verify Google Cloud Console has `https://<ref>.supabase.co/auth/v1/callback` and Supabase URL Configuration has your exact `/auth/callback` URL. |
| `plans_id_check` error when running `seed.sql` | Run the `alter table public.plans ...` migration snippet from Step 3 to include `'starter'`. |
| Redirects suddenly fail after 1 week | Supabase Free project auto-paused due to inactivity — restore it in the Supabase Dashboard. |
