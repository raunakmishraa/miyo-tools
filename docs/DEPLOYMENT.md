# Deployment guide

## 1. Configure Supabase
Follow [Supabase setup](../SUPABASE_README.md). For an existing project check migration history first. Never replay the initial schema over an initialized database.

## 2. Configure Cloudflare
Use the root wrangler.jsonc. Set PUBLIC_ORIGIN to your actual HTTPS origin. Set SUPPORT_CONTACT. Match SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY with the web build. Keep /auth/callback routed to the SPA. Neither the browser nor Worker needs a service key. Check deployed redirects, the login callback, quota enforcement and CORS before releasing.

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
