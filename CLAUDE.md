# auth: notes for Claude

The shared, optional sign-in at auth.praneeth-rdy.com for vibeboard, nxt and remember. Read `docs/DECISIONS.md` first; record every new decision or change there (dated, with who decided).

## Rules

- Never add Claude co-author or any Claude attribution to commits or PRs.
- Signing in is always optional. Nothing here may make an app require an account.
- Only the publishable key goes in front-end code. Never a secret or service-role key.
- Never type API keys, passwords or tokens into dashboards; the owner pastes them.
- New tables need RLS and explicit GRANTs. Run Supabase advisors after schema changes, and put every schema change in `supabase/migrations/`.
- The admin panel (repo `praneeth-rdy/admin`) uses the `admin` Edge Function and the admin SQL functions here; see docs/DATABASE.md "Admin". A new app can add `private.admin_metrics_<app>(uuid)` for its numbers.
- Return URLs are allowlisted in `src/lib/returnTo.ts`. Adding an app means adding its origin there, in `src/lib/apps.ts`, in the `app` check constraint, and in the purge function's app list.
- Copy follows the design: sentence case, no exclamation marks, one primary action per screen, errors with `role=alert`, reduced motion turns animation off.
- Terms and Privacy state only facts true of the build. Update them when what's stored or where changes, and ask the owner to review.
- Ask before changes that affect other sites on praneeth-rdy.com (DNS, cookies on `.praneeth-rdy.com`).
- Run `npm run typecheck && npm test && npm run build` before pushing.

## Stack

React 19, react-router 8, Vite 8, Tailwind 4, TypeScript, Vitest. Supabase (`@supabase/ssr` browser client with the cookie on `.praneeth-rdy.com`). Hosted on GitHub Pages from the `build` branch; `vite.config.ts` writes an `index.html` copy per top-level route and a `404.html` shell.
