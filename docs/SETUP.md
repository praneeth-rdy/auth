# Setup of outside services

What's configured outside this repo, and where. Secrets are never written here.

## DNS (Namecheap, praneeth-rdy.com → Advanced DNS)

| Type | Host | Value | For |
| --- | --- | --- | --- |
| CNAME | `auth` | `praneeth-rdy.github.io.` | GitHub Pages |
| CNAME | `admin` | `praneeth-rdy.github.io.` | GitHub Pages, admin panel (added 2026-12-22, TTL Automatic) |
| CNAME | `send` | `send.forge.rmta.net.` | Resend return path (bounces, SPF) |
| CNAME | `rsend` | `rsend-apne1.forge.rmta.net.` | Resend |
| TXT | `resend._domainkey` | `p=MIGfMA0…AQAB` (DKIM public key, from Resend) | Resend DKIM |

- Zoho's root MX (`mx`, `mx2`, `mx3.zoho.in`) and SPF are untouched.
- Resend's optional receiving MX (`receive-apne1.forge.rmta.net`) was deliberately **not** added: no mail is received through Resend.
- All records verified on `dns1.registrar-servers.com`, 2026-12-14.

## Resend

- Account: "Continue with Google" with `praneeth.kolanu.iitkgp@gmail.com`.
- Domain `praneeth-rdy.com`, region Tokyo (ap-northeast-1), return path `send`, open/click tracking off. Status **Verified** (2026-12-14).
- An API key with sending access is used in two places, both pasted by the owner:
  1. Supabase → Authentication → Emails → SMTP Settings → Password.
  2. Supabase Edge Function secret `RESEND_API_KEY` (used by `account-delete` for the deletion notice). *(both set 2026-12-14)*

## Supabase project `open-tools`

- Ref `hmvxrfhmjyzmqrkxyphv`, region ap-northeast-1, org praneeth-rdy, free plan.
- URL `https://hmvxrfhmjyzmqrkxyphv.supabase.co`. The URL and publishable key reach the front end as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`: from `.env.local` in development, from GitHub repo secrets of the same names in CI.
- **URL configuration:** Site URL `https://auth.praneeth-rdy.com`; redirect URL `https://auth.praneeth-rdy.com/**` only (the localhost entry used during setup was removed on 2026-12-14).
- **Email provider:** enabled; confirm email on; secure email change on; minimum password length 8; email OTP expiry 600 s; email OTP length 6.
- **SMTP** *(saved 2026-12-14; the owner pasted the API key)*: custom SMTP on; sender `no-reply@praneeth-rdy.com`, name `praneeth-rdy`; host `smtp.resend.com`, port 465, username `resend`, password = Resend API key.
- **Email templates** *(set 2026-12-14)*: Confirm sign up and Magic link or OTP (subject "Your verification code") and Reset password (subject "Your password reset code") show `{{ .Token }}`, the 6-digit code, rather than a link, because the site asks for the code. Plain branded HTML: "> praneeth-rdy", heading, one line, the code, a 10-minute note.
- **Rate limits** *(set 2026-12-14)*: minimum interval per user 30 s, matching the "Resend code in 0:30" timer. Emails per hour left at 30 (Resend's free tier allows 100 a day).
- **Google provider:** see below.
- **Database:** `supabase/migrations/` (see [DATABASE.md](DATABASE.md)). Extensions `pg_cron` and `pg_net`.
- **Edge Functions:** `account-delete`, `purge` and `admin` (2026-12-22), all deployed with verify_jwt off (they check auth themselves; see DATABASE.md). Deploy: `npx supabase@2 functions deploy <name> --project-ref hmvxrfhmjyzmqrkxyphv --no-verify-jwt`.

- **Admin role** *(2026-12-22)*: given once with SQL, `update auth.users set raw_app_meta_data = jsonb_set(raw_app_meta_data, '{roles}', '["admin"]') where email = '<admin email>'`. Holder: praneeth.kolanu.iitkgp@gmail.com.

## Google sign-in *(live 2026-12-14)*

- Google Cloud project `praneeth-rdy-auth` and OAuth client "auth.praneeth-rdy.com (Supabase)" under `praneeth.kolanu.iitkgp@gmail.com`. Client ID `490135758153-o2o359jusij39n98klhnaknsbetpmqm9.apps.googleusercontent.com` (public).
- Google Auth Platform: app name praneeth-rdy, External, **In production** (published 2026-12-14; only basic scopes, no logo, so no verification needed); home page, privacy and terms links on auth.praneeth-rdy.com; authorised domains praneeth-rdy.com and the Supabase project domain.
- OAuth client type Web; authorised JavaScript origin `https://auth.praneeth-rdy.com`; redirect URI `https://hmvxrfhmjyzmqrkxyphv.supabase.co/auth/v1/callback`.
- Client ID and secret go in Supabase → Sign In / Providers → Google (the owner pastes the secret).
- `PROVIDERS.google` is `true` in `src/config.ts`.

## GitHub

- Repo `praneeth-rdy/auth` (public). CI: `.github/workflows/build-export.yaml` publishes `dist/` to the `build` branch.
- Pages *(live 2026-12-14)*: deploy from branch `build`, root; custom domain `auth.praneeth-rdy.com` (also in `public/CNAME`); Let's Encrypt certificate issued; HTTPS enforced. Deep links such as `/signup/verify` are served by `404.html`, so they work but return status 404.
- Repo secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (set 2026-12-14), passed to `npm run build`. The build fails if either is missing.
- Optional repo secret `TOKEN` (a PAT) so the push to `build` triggers the Pages build, as in the sibling repos.
