# Deploy Miyo Tools on Netlify Free

One Git repository builds one site. Netlify serves the React app, bundles the redirect Edge Function and handles deep links. Shared TypeScript is compiled directly from source. Supabase continues to run Auth, PostgreSQL and RPCs. No Cloudflare deployment is needed.

## Connect the site

1. In Netlify, open the existing site’s build settings or import `raunakmishraa/miyo-tools` from GitHub. Select `main`.
2. Clear any previous monorepo selection, including `apps/web`. Leave **Base directory** and **Package directory** empty. Remove old command and publish overrides. The root [netlify.toml](../netlify.toml) sets Node 24, `npm run build` and `dist`. Leave the Functions directory at its default. Netlify discovers `netlify/edge-functions` separately.
3. Deploy the latest commit with a cleared build cache for the first migration. The linked Supabase project needs no environment variables. Never put database passwords, service keys or OAuth secrets into Vite variables.
4. In Supabase **Authentication → URL Configuration**, set Site URL to the final production HTTPS origin and add the exact URL `https://YOUR-SITE.netlify.app/auth/callback` to Redirect URLs. Substitute your custom domain if applicable. Keep the Google provider callback on Supabase. See [Auth setup](../SUPABASE_README.md) for a different project.
5. Watch both providers’ free usage limits. A hosting plan with unlimited links in the app still consumes requests, bandwidth and database resources. Keep any automatic paid recharge disabled.

## Verify

Run `npm ci`, `npm test` and `npm run build` at the root. Use `npm run dev` for the UI or `npx netlify dev` to include edge routing. After deployment check the following.

- GET `/api/v1/health` returns JSON with `configured: true`. This checks configuration only.
- Refresh `/plans`, `/app/analytics` and `/tools/qr-generator` directly. Check email and Google sign-in.
- Use `curl -I https://YOUR-SITE.netlify.app/ALIAS` with an active alias. Expect HTTP 302 with the correct Location. Repeat with `/r/ALIAS`. HEAD skips tracking. Test a browser visit and a dynamic QR scan in analytics.
- Previously distributed URLs keep their original hostname. Keep that domain routed to this site or maintain its old redirect service.

## Activation codes

Run `npm run issue-code -- --plan business --months 1 --issuer ops`. Apply only the generated SQL in Supabase and share the plaintext code privately.
