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
