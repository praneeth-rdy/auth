# Database

Supabase project `open-tools`. Source of truth: `supabase/migrations/`.

## Tables (schema `public`, RLS on all)

### `profiles`
One row per user, made by the `on_auth_user_created` trigger (`private.handle_new_user`).

| Column | Notes |
| --- | --- |
| `id` | = `auth.users.id`, cascades on user delete |
| `delete_after` | set when the account is scheduled for deletion; null otherwise |
| `created_at` | |

- People can read their own row and set `delete_after` back to null (cancel). They **cannot** schedule deletion themselves: only the `account-delete` function sets it, so a sign-out everywhere always comes with it.

### `app_states`
One row per user and app that has synced. Primary key `(user_id, app)`. `app` ∈ `vibeboard`, `nxt`, `remember`.

| Column | Notes |
| --- | --- |
| `first_synced_at`, `last_synced_at` | |
| `deleted_at` | set when the person deletes that app's data; null = active. Restorable for 30 days |

### `sync_items`
Every synced item. Primary key `(user_id, app, kind, id)`.

| Column | Notes |
| --- | --- |
| `kind` | item type, e.g. `task`, `list`, `card`, `board` (`^[a-z][a-z0-9_]{0,31}$`) |
| `id` | the app's own id (nanoid), 1–64 chars |
| `data` | jsonb, ≤ 1 MB |
| `deleted` | tombstone |
| `updated_at` | client edit time, ms since epoch: **last writer wins** on this |
| `server_updated_at` | set by the server on every accepted write; apps pull `> last seen` |

- Trigger `private.sync_items_before_write`: on update, a write with an older `updated_at` is silently skipped; identity columns can't change; `server_updated_at` is set.
- Reads and writes require `private.can_sync(app)`: the app has an `app_states` row without `deleted_at`, and the account isn't scheduled for deletion. So deleted data disappears from the apps at once and comes back on restore.

## Storage

Private bucket `sync`, 25 MB per file, JSON only. Paths are `<user id>/<app>/<file>.json` (vibeboard board contents). Policies mirror `sync_items`: own folder, and `can_sync` for read and write.

## Edge Functions

- **`account-delete`** (POST, the person's own access token): sets `profiles.delete_after` to now + 30 days, signs the person out everywhere, and emails a notice through Resend if `RESEND_API_KEY` is set. Uses `@supabase/server` `withSupabase({ auth: 'user' })` to check the token.
- **`purge`** (called daily by pg_cron at 03:17 UTC, job `purge-deleted-accounts`): deletes users whose `delete_after` has passed, with their storage files (rows cascade), and removes app data deleted more than 30 days ago. It only acts on rows whose dates have passed, so calling it early does nothing.

Both run with verify_jwt off: the new secret keys are not JWTs, and `account-delete` checks the user token itself.

## Checks run (2026-12-14)

- RLS test with two users in a rolled-back transaction: newer write kept, stale write skipped; user B sees none of A's items or app states and only its own profile; app delete hides items, restore shows them.
- Security and performance advisors: no lints.
- `purge` returned zeros; `account-delete` without a token returned 401.
