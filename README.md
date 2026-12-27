# Miyo Tools — Release 1

Workspace for everyday business tasks by **Miyo Holding** (*Building Possibilities.*).

Release 1 ships exactly two tools:
- **URL Shortener** (`/tools/url-shortener`)
- **QR Generator** (`/tools/qr-generator`)

## Structure

- `packages/contracts/` — Shared TypeScript types, strict URL/alias validation, Base62 code generator, reserved words, plan definitions, and tested QR presets.
- `apps/web/` — React 19 + TypeScript + Vite + Tailwind CSS v4 frontend with self-hosted Inter Variable, theme-aware attached Miyo logo variants, local QR encoder (`qrcode` 1.5.4) + independent byte decoder (`jsqr` 1.4.0).
- `apps/worker/` — Cloudflare Worker handling `/r/{code}` fast public redirects, `/auth/*`, `/api/v1/*`, security headers, and static asset fallback.
- `supabase/` — PostgreSQL schema migration (`0001_initial_schema.sql`), RLS policies, atomic RPCs, plan seed, and SQL test checklist.
- `scripts/issue-code.mjs` — Audited operator script to generate 160-bit one-time activation codes (outputs SHA-256 digest SQL only).

## Local Development

```bash
npm install
npm run test
npm run typecheck
npm run build
npm run dev
```

When running `npm run dev` without a connected Supabase / Cloudflare Worker backend, the `/sign-in` screen offers a clearly labeled **Local preview workspace** that enforces the same validation, 5/day shared UTC quota, tombstone deletion, static/dynamic QR verification, and test code redemption rules inside your browser.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for zero-cost Cloudflare Workers + Supabase deployment instructions.
