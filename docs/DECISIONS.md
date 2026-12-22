# Decision log

Decisions made while building auth.praneeth-rdy.com and optional sync. Newest last. Each entry says what was decided, why, and who decided it.

## 2026-12-14

### Scope
- **One shared sign-in at `auth.praneeth-rdy.com`** for the praneeth-rdy apps, built on Supabase. *(owner)*
- **Accounts are optional.** The apps keep working exactly as they do now, with no login and no prompts. Only someone who wants their data saved and synced signs up. *(owner)*
- **Sync covers vibeboard, nxt and remember only**, the three apps in the designs. CV-Buddy is left out for now. *(owner)*
- The auth site's text stays app-neutral ("vibeboard, nxt, remember & many more"), so new apps can be added without copy changes. *(design)*

### Stack and hosting
- **The auth front end uses the same stack as the apps:** React, TypeScript, Vite and Tailwind. *(owner)*
- **It's hosted on GitHub Pages**, like the other apps: CI builds on every push to `main` and publishes `dist/` to the `build` branch. *(Claude, matching the sibling repos)*
- **DNS:** a CNAME record `auth` → `praneeth-rdy.github.io.` in Namecheap (added 2026-12-14 and checked on Namecheap's nameservers). *(owner asked; Claude added it)*

### Supabase
- **Project:** the existing `open-tools` project (ref `hmvxrfhmjyzmqrkxyphv`, region ap-northeast-1 / Tokyo, org `praneeth-rdy`). It was empty when this work started. *(Claude, as it was created for this the same day)*
- The browser uses the **publishable key** (`sb_publishable_…`). It's safe to ship in the browser because row-level security protects every row. The service-role key is never put in a front end.

### Sign-in methods
- **First release: email + password, and Google.** The Microsoft button stays hidden until a Microsoft Entra app is set up. *(owner)*
- **Google Cloud and the OAuth app** are under `praneeth.kolanu.iitkgp@gmail.com`. *(owner)*
- **Sign-up follows the design:** name + email, then a 6-digit email code, then a password. In Supabase terms: `signInWithOtp` → `verifyOtp(type: 'email')` → `updateUser({ password })`.
- **Password reset follows the design:** email, then a 6-digit code, then a new password, then other sessions are signed out. In Supabase terms: `resetPasswordForEmail` → `verifyOtp(type: 'recovery')` → `updateUser` → `signOut({ scope: 'others' })`.
- **Codes:** 6 digits, valid for 10 minutes, resend after 30 seconds (the design's proposed defaults, set in Supabase Auth settings).

### Email sending
- **Supabase's built-in sender can't be used:** it only delivers to the project team, at about 2 emails an hour.
- **Zoho's free plan can't be used either:** Zoho Mail settings show POP as paid-only and IMAP as "not available for your account". Zoho requires IMAP or POP to be on before it accepts SMTP from outside apps. *(checked in Zoho, 2026-12-14)*
- **Decision: Resend (free tier, 3,000 emails a month, 100 a day)** sends the auth emails as `no-reply@praneeth-rdy.com` through Supabase's custom SMTP settings. *(owner)*
  - **Resend account:** created with "Continue with Google" using `praneeth.kolanu.iitkgp@gmail.com`. *(owner)*
  - **DNS:** Resend's records go on the `send` subdomain (return path / bounce MX and SPF) and on `resend._domainkey` (DKIM). The root domain's MX and SPF stay Zoho's, so `hi@` and its aliases are unaffected.

### Help, legal, analytics
- **Help** links to `contact@praneeth-rdy.com`, an existing Zoho alias. *(owner)*
- **Terms and Privacy** are short, plain pages that state only facts true of the build: what's stored, where it's stored, that it's optional, and how to delete it. The owner reviews them. *(owner)*
- **No analytics on the auth site.** *(owner)*

### Account and data deletion (design update, 2026-12-14)
- **An Account page** lets people edit their profile, see their sign-in methods, and download or delete one app's synced data. It also has "Sign out everywhere" and "Delete account". *(design)*
- **Deleting one app's data** asks the person to type DELETE. The data can be restored from the Account page for 30 days, then it's purged. *(design)*
- **Deleting the account** happens in two steps: an optional download, then typing DELETE. The person is signed out everywhere at once, and signing in within 30 days lets them cancel. After 30 days the account and everything synced to it are deleted permanently. A confirmation email is sent. *(design)*
- The 30-day grace period is the design's proposed default. *(design)*

### Session sharing across subdomains
- The Supabase session is kept in **a cookie on `.praneeth-rdy.com`** (Secure, SameSite=Lax), so every app subdomain can read it. `@supabase/ssr`'s `createBrowserClient` is used with a cookie domain.
- **Differs from the design's suggestion:** the design suggests an HttpOnly cookie. That needs a server to set it, and these sites are static GitHub Pages, so the cookie is readable by JavaScript on the praneeth-rdy.com subdomains. This is the standard Supabase browser setup. Any script running on any `*.praneeth-rdy.com` subdomain could read the session, so the apps must never load untrusted third-party scripts on pages that touch sync. *(Claude; flagged to the owner)*
- **Return URLs are allowlisted:** `https://vibeboard.praneeth-rdy.com`, `https://nxt.praneeth-rdy.com`, `https://remember.praneeth-rdy.com`. Any other `return` value, localhost included, is ignored. *(localhost allowance removed 2026-12-14, owner)*

### Sync model
- **Per item, not one snapshot per app.** *(owner)*
  - Each task, list, card, stack or board is its own row.
  - The newest edit of each item wins (last writer wins on a client-side `updated_at`).
  - Deletes are recorded as tombstones, so they sync too.
  - Two devices editing different items never clash.
- **vibeboard board contents go to Supabase Storage**, not a table row, because embedded images can make a board several MB. *(Claude)*
- **Sync is added to each app by this repo's Claude session, after auth is live**, one app at a time. The app's privacy copy and CLAUDE.md rules are updated at the same time (for example vibeboard's "never imply sync or a cloud" and nxt/remember's "data never leaves the browser"). *(owner)*
- The apps make **no network calls to Supabase for signed-out visitors.** *(owner: "no logins or noise")*

### Git
- **No Claude co-author or attribution lines in commits**, matching every sibling repo's CLAUDE.md. *(owner's standing rule)*

### Build details and differences from the design (2026-12-14)
- **Resend:** domain verified, region Tokyo, tracking off. DNS records are listed in [SETUP.md](SETUP.md). Resend's receiving MX was deliberately not added. *(Claude)*
- **Deletion runs on Supabase:** an Edge Function `account-delete` schedules it (sets `delete_after`, signs out everywhere, emails the notice); a daily pg_cron job calls `purge`. See [DATABASE.md](DATABASE.md). *(Claude)*
- **People can cancel deletion but not schedule it directly** (RLS only allows setting `delete_after` back to null), so scheduling always comes with the sign-out everywhere. *(Claude)*
- **"N tries left" isn't shown** on wrong codes: Supabase doesn't expose a remaining-tries count. *(Claude)*
- **Wrong and expired codes share one message** ("That code isn't right, or it has expired…"): Supabase returns `otp_expired` for both. *(Claude)*
- **"There's already an account with this email" is found after the code, not before:** checking first would tell anyone whether an email has an account. The code signs in to the existing account; one that already has a password skips step 3. *(Claude)*
- **The forgot-password page can't say "this account uses Google"** for the same reason; the design's general note is shown instead. *(Claude)*
- **`user_metadata.has_password`** marks accounts that set a password; it only changes which screen is shown, never what anyone can access (user metadata is editable by the user). *(Claude)*
- **The Google button was hidden** until the Google OAuth client was set up; it was turned on 2026-12-14 after the Google app was published. *(Claude)*
- **Routes:** `/`, `/signup`, `/signup/verify`, `/signup/password`, `/forgot`, `/forgot/code`, `/forgot/password`, `/forgot/done`, `/callback`, `/redirecting`, `/account`, `/account/pending`, `/account/apps/:app/delete`, `/account/delete`, `/account/delete/confirm`, `/account/deleted`, `/terms`, `/privacy`. GitHub Pages has no rewrites, so the build writes an `index.html` copy per top-level route plus `404.html`; deeper routes load through `404.html`. *(Claude)*
- **Front-end Supabase values come from the environment**, not the code: `.env.local` (gitignored) in development and GitHub repo secrets `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` in CI. The build stops if either is missing. The publishable key still ends up in the built JavaScript, as every browser needs it; keeping it out of the repo just keeps configuration in one place. *(owner, 2026-12-14)*

### App sync decisions (2026-12-14)
- **Settings stay per device** in every app (theme, haptics, session size and the like are not synced). *(owner)*
- **"Delete everything" / "Delete all data" in an app deletes the account copy too**, so it removes that data on every synced device. Deleting only locally isn't offered, because the next sync would bring the data back. *(owner)*
- **The apps' product line stays "No account needed".** Sign in and sign up are optional; copy says data is saved in this browser, with optional sign-in to sync. *(owner)*
- **Fixed before release:** remember undo after push no longer brings a review back; remember prunes deletion records after 90 days (as nxt does); nxt backup import no longer double-counts other devices' streak days; vibeboard keeps boards from a previous account out of a newly signed-in account; vibeboard writes board content to versioned files so a row always points to its exact content. *(owner)*
- **vibeboard's structured data no longer calls it MIT / open source.** *(owner)*
- **No sync while offline:** the apps don't keep the sync code in their offline cache, so signed-out visitors never download it. A signed-in person who opens an app offline keeps working locally, and every change made since the last sync is uploaded once they're back online. *(owner, 2026-12-14)*
- **Fixed: return to the app after Google sign-in.** Auth events right after OAuth re-ran the redirect and sent people to the account page; the redirect is now decided once and never cancelled (regression test in `tests/redirecting.test.tsx`). *(Claude, 2026-12-14)*
- **Signed-in people keep full offline use.** Considered requiring a connection for signed-in users to avoid conflicts; rejected because the apps are local-first and that would make signing in a downgrade. Conflicts stay small: one person's own devices, newest edit wins per item (not per dataset), review logs and done counts combine, deletes sync as tombstones. On reconnect each app uploads everything changed since its last successful sync. The status reads "Offline · changes will sync when you're back online". *(Claude, owner delegated, 2026-12-14)*
- **Google's own sign-in button.** Google's redirect screen named the Supabase project address ("continue to hmvxrfhmjyzmqrkxyphv.supabase.co"). The sign-in and sign-up pages now draw Google's own button (Google Identity Services, `src/lib/google.ts`) and pass its ID token to `supabase.auth.signInWithIdToken` with a hashed nonce, so Google names auth.praneeth-rdy.com. Google's script loads only on those two pages, never in the apps; if it can't load, our button and the redirect flow are used instead. Trade-offs accepted: Google draws the button (about 40 px tall, Google's font), and it may show "Continue as <name>". Privacy page updated to say Google may see visits to those pages. Custom Supabase domain (paid) rejected. *(owner, 2026-12-14)*
- **Tested end to end by the owner (2026-12-14):** Google sign-in with Google's own button, return to nxt, first sync from nxt, remember and vibeboard on a Mac, then sign-in and sync on an Android phone with the data showing there and edits syncing between the two. *(owner, 2026-12-14)*
- **Tests on pull requests.** Each repo (auth, nxt, re-member, vibeboard) has `.github/workflows/test.yaml`: typecheck, unit tests and build on every pull request to main, plus Playwright e2e in nxt and re-member. Nothing is published from it. Supabase values fall back to placeholders for PRs from forks. Direct pushes to main still run the build-and-publish workflow. *(owner, 2026-12-17)*
- **nxt streak after importing a backup:** imported done counts are kept apart and per day the larger of (all devices' own counts) and (each importing device's own + imported) is used, so imports never double-count. **vibeboard:** the per-board account-ownership guard now has pure and engine-level tests. *(Claude, owner asked, 2026-12-17)*
- **Stale cached copy after a deploy.** A signed-in visitor still running an old cached copy of nxt or vibeboard asked for an engine file the deploy had removed, and sync stopped while the app said "Offline". Now, if the engine fails to load while online, the app lets the new service worker take over and reloads once (per-tab flag, no loops). Updates otherwise still apply once all of an app's tabs are closed. *(Claude, 2026-12-17)*
- **App updates apply on the next reload** (nxt, vibeboard): the new service worker takes over as soon as it's installed instead of after every tab closes; an already-open page that can't load an old lazy file reloads once into the new version (online only). **Versions:** auth, nxt, re-member and vibeboard bumped to 0.2.0 for sign-in and sync. *(owner, 2026-12-17)*

## 2026-12-22: Admin panel (admin.praneeth-rdy.com)

- **Built from the admin design canvas** (https://claude.ai/artifact/8Yq5GsySoVQErjLx2zzQcw); screens, text and the "Admin rules" board followed as they are. Front end in the public repo `praneeth-rdy/admin`; database and server here. *(owner)*
- **Roles:** every account is a normal user; `admin` is an extra role in `app_metadata.roles` (only the service key can change it, never the user). Given to praneeth.kolanu.iitkgp@gmail.com only. One admin, so no role screens. *(owner)*
- **Sign-in:** the shared session from this site, no separate login. `https://admin.praneeth-rdy.com` is allowed as a return URL (`src/lib/returnTo.ts`, `ADMIN_ORIGIN`); it isn't in `APPS` because it syncs nothing. *(owner)*
- **Server checks:** the `admin` Edge Function reads the caller's role from `auth.users` on every request (not from the token) and holds the service key. The SQL functions it calls are executable by `service_role` only. *(owner)*
- **Metadata only:** responses carry counts, dates and sizes. Per-app numbers that need item fields (nxt open tasks and streak, remember due today and reviews) are computed inside the database and only numbers leave it. *(owner)*
- **No new event, trace or audit tables** (free 500 MB tier). The overview is counted from `auth.users`, `auth.identities`, `profiles`, `app_states`, `sync_items` and Storage metadata on each load. Storage per app = row sizes (`pg_column_size`) + Storage file sizes. *(owner)*
- **Suspension:** Supabase's ban (`ban_duration`; 876000h stands for "until unsuspended") blocks sign-in; `private.suspensions` keeps only the end date and the optional reason; `can_sync` also refuses a suspended account so sync stops at once; sessions are removed. The auth site now says "This account is suspended. Questions: contact@praneeth-rdy.com" for `user_banned`. *(owner)*
- **Deletion reuses** `profiles.delete_after`, `app_states.deleted_at`, the 30-day grace and the `purge` job. No "who requested" field: the panel says "Requested on <date>". Whole-account deletes email the user; app-data deletes don't. The type-the-email confirm is checked on the server too. *(owner)*
- **Apps aren't hard-coded** in the panel: apps come from `app_states`; icons from `/apps/<app>-icon.svg` on this site; numbers from an optional `private.admin_metrics_<app>(uuid)` SQL function (nxt and remember have one; others show plain counts per item kind). vibeboard shows boards only: "shared" and "biggest board" were dropped (no sharing exists; item counts need board content). *(owner)*
- **Password reset and resend verification** send a short email (Resend, same sender) pointing to `/forgot` or `/signup`, not a code, since codes need a page the person opened. *(owner)*
- **Not drawn, kept minimal, for review:** "Resend verification" replaces "Send password reset" for unverified users; a suspended user's page shows the end date and reason; deleted app data shows "Restore app data" during the 30 days; the server refuses to suspend or delete the admin's own account. *(Claude)*
- **DNS:** CNAME `admin` → `praneeth-rdy.github.io.`, TTL Automatic, on Namecheap. *(owner asked; Claude added it)*
- **Independent review (2026-12-22) and fixes:** no privilege escalation, injection or content leaks found. Fixed: per-app metrics functions moved to `private` so a new one can't be exposed through the Data API by mistake; bad synced data can no longer break a user's admin page (metrics errors caught, casts guarded); `has_password` comes from the stored password, not editable metadata; search matches text literally; page numbers clamped; suspend accepts only 7, 30 or "until unsuspended" (an undo restores the original end date); suspend writes the suspension row before the ban and unsuspend clears it before lifting the ban; "Unsuspend" also shows on an account that is pending deletion. Accepted as designed: a person can undo an admin's account or app-data deletion by signing in within 30 days (the email says so); access tokens stay valid up to an hour after sign-out everywhere. *(Claude)*
