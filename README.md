# auth

The optional, shared sign-in for apps by praneeth-rdy, served at **https://auth.praneeth-rdy.com**.

Every app (vibeboard, nxt, remember) works without an account. Signing in here only adds sync: data saved to the account and kept the same across devices.

## What's here

- `src/`: the sign-in site (React, Vite, Tailwind, TypeScript). Sign in, sign up with an email code, reset password, account page, per-app download and delete, and account deletion.
- `supabase/`: the database schema (migrations) and Edge Functions (`account-delete`, `purge`) for the Supabase project `open-tools`.
- `docs/`: decisions, setup of outside services, the database, and the sync spec the apps follow.

## Develop

```sh
npm install
npm run dev        # http://localhost:5180
npm run typecheck
npm test
npm run build      # dist/, with copies of index.html per route for GitHub Pages
```

Pushing to `main` runs typecheck, tests and build, then publishes `dist/` to the `build` branch, which GitHub Pages serves.

## Docs

- [docs/DECISIONS.md](docs/DECISIONS.md): what was decided and why
- [docs/SETUP.md](docs/SETUP.md): DNS, Supabase, Resend, Google, GitHub Pages
- [docs/DATABASE.md](docs/DATABASE.md): tables, policies, functions, the purge job
- [docs/SYNC.md](docs/SYNC.md): how an app signs in and syncs

## License

MIT
