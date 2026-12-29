# Sync spec for the apps

How vibeboard, nxt and remember add optional sync. Status: live in all three apps since 2026-12-14 (merged from each app's `sync` branch).

## Principles

- The app works exactly as today when signed out. **No Supabase request is made for signed-out visitors**: the app first checks for the auth cookie (`sb-hmvxrfhmjyzmqrkxyphv-auth-token` on `.praneeth-rdy.com`, possibly chunked as `.0`, `.1`) and only then lazy-loads the Supabase client.
- Local storage stays the source the UI reads from. Sync copies changes up and down in the background.
- Sync is turned on by the person, in the app's settings: "Sign in to sync" links to `https://auth.praneeth-rdy.com/?return=<current URL>`.

## Client

```ts
createBrowserClient(URL, PUBLISHABLE_KEY, {
  cookieOptions: { domain: '.praneeth-rdy.com', path: '/', sameSite: 'lax', secure: true },
})
```

Same URL, publishable key (from env / repo secrets) and cookie options as `src/lib/supabase.ts`, so the session is shared.

## Turning sync on

1. Insert `app_states (app)`; if it exists with `deleted_at` set, the person deleted it: say so and offer to start again (which needs a restore from the account page, or a fresh start after purge).
2. First sync merges: push every local item with its `updated_at`, then pull everything. Last writer wins per item.

## Ongoing

- **Push:** on each local change, upsert `sync_items (app, kind, id, data, deleted, updated_at)`. Debounce, batch, retry when back online. Deletes become `deleted: true` (tombstones), never row deletes.
- **Pull:** on load, on focus and every few minutes, select rows with `server_updated_at > last_pulled` and apply those whose `updated_at` is newer than the local copy.
- Update `app_states.last_synced_at` after a successful sync.
- vibeboard board contents (with images) go to Storage at `<uid>/vibeboard/<boardId>/<docUpdatedAt>.json` (a new file per content version); the `board` item in `sync_items` holds metadata and `docUpdatedAt`.

## Kinds

| App | Kinds |
| --- | --- |
| nxt | `task`, `list` (whole object each); `done` (one per device: `{ log: { date: count } }`, summed for streaks); `habit` (whole object: name, start day, rules over time, optional time of day; a rule may have `freq: 'weekly'` with `weekDays` (0 = Sun) or `freq: 'monthly'` with `monthDay` 1–31, shorter months using their last day; no `freq` means daily); `habit_day` (id = `<habitId>:<YYYY-MM-DD>`, `{ count, dismissed? }` where `dismissed: true` marks a habit given up on for that day, one row per habit per day so days merge separately). Settings stay per device |
| remember | `stack`, `card` (whole object; a card carries its review state); `log` (id = UTC day `YYYY-MM-DD`, `{ entries }`, entries from devices are combined), with undo tombstones keyed `<time>|<cardId>`. Settings stay per device |
| vibeboard | `board` (id = board id; data `{ name, createdAt, docUpdatedAt, tooLarge? }`) + Storage file `<uid>/vibeboard/<boardId>/<docUpdatedAt>.json` = `{ type: "vibeboard-board", version: 1, doc }`. View position and thumbnails stay per device. Each board remembers which account it synced with, so signing in with another account never mixes boards. Pulls before pushing, since Storage files aren't last-writer-wins |

## Offline

- Everyone can use the apps offline, signed in or not. The sync code is not in the offline cache; when it can't load (offline) it is retried on `online`, focus and visibility.
- When sync starts, it uploads everything changed since the last successful sync, found from stored edit times, not only changes it watched while running.
- Status while signed in and offline: "Offline · changes will sync when you're back online".

## When the cloud copy goes away

- If reads start failing with RLS (app data deleted on the account page, or the account scheduled for deletion), the app stops syncing, keeps local data untouched, and shows a quiet note in settings: "Sync is off: this app's data was deleted from your account."
- Signing out in the app only stops sync; local data stays.

## Copy and rules to update in each app when sync lands

- Privacy copy: "saved in this browser" stays true for signed-out use; add that signed-in sync stores data with the account (link to auth.praneeth-rdy.com/privacy).
- CLAUDE.md rules such as vibeboard's "never imply sync or a cloud" change to "never imply sync unless signed in".
