# Miyo Tools — Release 1

Workspace for everyday business tasks by **Miyo Holding** (*Building Possibilities.*).

Release 1 ships exactly two tools:
- **URL Shortener** (`/tools/url-shortener`)
- **QR Generator** (`/tools/qr-generator`)

## Structure

- `packages/contracts/` — Shared TypeScript types, strict URL/alias validation, Base62 code generator, reserved words, plan definitions, and tested QR presets.
- `apps/web/` — React 19 + TypeScript + Vite + Tailwind CSS v4 frontend with self-hosted Inter Variable, theme-aware attached Miyo logo variants, local QR encoder (`qrcode` 1.5.4) + independent byte decoder (`jsqr` 1.4.0).
- `apps/worker/` — Cloudflare Worker handling `/{code}` and legacy `/r/{code}` fast public redirects, health checks, security headers, and static asset fallback.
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

Apply migration 0005 before deploying the web app and Worker together. The Worker resolves active GET requests through miyo_visit, with read-only fallback on failure. HEAD and explicit prefetch requests use miyo_resolve. Run supabase/tests/analytics.sql to check counting and isolation in a rollback-only transaction.

Open /app/analytics to filter by alias. Totals cover retained links from the start of collection. Growth compares clicks on the last seven UTC dates including today with the preceding seven. Newly rendered dynamic QR codes carry a qr query parameter identifying their saved recipe. Visits to that URL are counted as scans instead of clicks while the recipe exists. Old printed codes without a marker and shared plain links count as clicks. These are request counts, not unique people or verified camera events. Static QR codes go straight to their destinations. No visitor identifiers are stored by analytics.
