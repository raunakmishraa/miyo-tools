# Deployment Guide (Zero-Cost Pilot Envelope)

## 1. Provision Supabase Free
1. Create a Supabase Free project near your pilot audience.
2. Run `supabase/migrations/0001_initial_schema.sql` then `supabase/seed.sql`.
3. Configure Google OAuth under **Authentication → Providers → Google**.
4. Set exact callback allowlists pointing to `<PUBLIC_ORIGIN>/auth/callback`.

## 2. Configure Cloudflare Worker & Secrets
Copy `.dev.vars.example` to `.dev.vars` for local `wrangler dev`. In production, upload secrets with `wrangler secret put`:
- `SUPABASE_SECRET_KEY`
- `SESSION_ENCRYPTION_KEY`
- `QUOTA_HMAC_KEY`
- `CSRF_SECRET`

Public values (`PUBLIC_ORIGIN`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPPORT_CONTACT`) live in `wrangler.jsonc` / environment bindings. Never prefix credentials with `VITE_`.

## 3. Build & Deploy
```bash
npm run build
npx wrangler deploy
```

## 4. Issue One-Time Activation Codes (Operator Only)
```bash
node scripts/issue-code.mjs --plan business --days 30 --qr-limit 200 --issuer <operator-id>
```
Store only the printed SHA-256 digest SQL in `private.activation_codes`. Deliver the plaintext code securely outside the app once.
