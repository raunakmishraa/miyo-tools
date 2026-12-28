# Supabase Auth for Miyo Tools

The web app uses supabase-js with PKCE, session persistence and automatic refresh. It verifies the access token with Auth and loads the signed-in user's workspace from PostgreSQL before rendering private pages. The session is stored by the browser SDK. Protect against XSS and never log tokens. Sign out revokes the current session. Old browser-only data does not establish an identity or migrate into any user's account.

## Configuration

The defaults in contracts/project.ts point to project szoslqaofwqhouulpmzo using a public publishable key. No environment file is needed for this project. For another project set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in root .env.local and in Netlify for both builds and functions. Update the allowed connect-src origin in netlify.toml and server/security/headers.ts. Never include a secret or service role key.

1. On a fresh project apply all supabase/migrations files in numeric order and run supabase/seed.sql. Existing linked projects should check applied migration names before using the CLI. Connector-generated timestamps can differ from repository numbering.
2. In Supabase Authentication enable Email and Google. Keep email confirmation on. Configure SMTP for real external recipients. Built-in delivery may be limited to project members. Existing verified sign-ins do not require email delivery.
3. In Google Cloud configure the OAuth web client redirect as https://szoslqaofwqhouulpmzo.supabase.co/auth/v1/callback and save the Google client ID and secret only in the Supabase provider dashboard. Check authorized testers if the OAuth consent app is in testing.
4. In Supabase Auth URL Configuration set Site URL to the production site. Allow http://localhost:5173/auth/callback and the exact production HTTPS origin followed by /auth/callback. Add additional port or host variants only if you use them. The callback must serve the React app directly.
5. Run npm ci and npm run dev from the repository root with Node 24. Use the same browser for signup and email confirmation. When opening the confirmation in a different browser, sign in with email afterwards.

## Verification and operations

- Check /app redirects signed-out visitors to sign-in. Test incorrect password, registration and confirmation, Google consent and cancellation, hard reload, logout and a second account. Ensure no cross-account results. Test a short link in an incognito browser and scan an exported QR.
- Run npm test, npm run typecheck and npm run build. Run supabase/tests/authenticated_workspace.sql in SQL Editor for a rollback-only database check.
- Member reads and mutations use miyo_workspace with auth.uid() and workspace ownership. Public redirects use miyo_lookup. The Netlify Edge Function handles /{code}, legacy /r/{code} and /api/v1/health. Workspace data is loaded as a snapshot on login and writes. Paginate on the server before large-volume use.
- Free usage depends on the IP headers passed through the Supabase gateway. Verify network grouping in production. If no IP header reaches PostgreSQL the counter falls back to the user. Do not treat it as a verified anti-abuse boundary.
- Review public.abuse_reports and private.audit_logs regularly. A deletion request suspends the profile and disables public resolution. Operators must complete erasure manually, respecting link reservations and foreign keys before removing an Auth identity.

## Google sign-in returns to localhost

For the current Netlify deployment, open [Supabase Auth URL Configuration](https://supabase.com/dashboard/project/szoslqaofwqhouulpmzo/auth/url-configuration).

- Set Site URL to `https://miyo-tools.netlify.app`.
- Add `https://miyo-tools.netlify.app/auth/callback` to Redirect URLs. Keep `http://localhost:5173/auth/callback` for development.
- Save both settings. Start a new login from the deployed origin. Google Cloud should still point to the Supabase callback in step 3.

The app sends its current origin plus `/auth/callback`. If Supabase rejects that URL, it can fall back to Site URL. These hosted Auth settings are separate from SQL migrations and GitHub deployments.

For public access, check Netlify's production visitor access settings. In a private browser window, the homepage and callback should serve the app without requiring a Netlify account. A 401 with a Netlify login page means access protection runs before the app.
