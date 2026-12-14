-- Optional account sync for the praneeth-rdy apps (vibeboard, nxt, remember).
-- See docs/DATABASE.md for the model. Every table is owner-only through RLS.

-- ---------------------------------------------------------------------------
-- Helpers live in a schema the Data API does not expose.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- profiles: one row per account. `delete_after` is set when the person asks
-- to delete their account (30-day grace). Only the account-delete Edge
-- Function sets it; the person can clear it (cancel) themselves.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  delete_after timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

grant select on public.profiles to authenticated;
grant update (delete_after) on public.profiles to authenticated;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

-- People may only cancel a scheduled deletion, never schedule or move it.
create policy "profiles: cancel own deletion" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and delete_after is null);

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- app_states: which apps an account has synced, and per-app deletion
-- (`deleted_at`, restorable for 30 days, then purged).
-- ---------------------------------------------------------------------------
create table public.app_states (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  app text not null check (app in ('vibeboard', 'nxt', 'remember')),
  first_synced_at timestamptz not null default now(),
  last_synced_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, app)
);
alter table public.app_states enable row level security;

grant select, insert, update (last_synced_at, deleted_at) on public.app_states to authenticated;

create policy "app_states: read own" on public.app_states
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "app_states: add own" on public.app_states
  for insert to authenticated
  with check ((select auth.uid()) = user_id and deleted_at is null);

create policy "app_states: update own" on public.app_states
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- True when the signed-in person may read or write this app's synced data:
-- the account is not scheduled for deletion and the app's data is not deleted.
-- SECURITY INVOKER: it only reads rows the caller can already see.
create function private.can_sync(p_app text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_states s
    join public.profiles p on p.id = s.user_id
    where s.user_id = (select auth.uid())
      and s.app = p_app
      and s.deleted_at is null
      and p.delete_after is null
  );
$$;
revoke all on function private.can_sync(text) from public;
grant execute on function private.can_sync(text) to authenticated;

-- ---------------------------------------------------------------------------
-- sync_items: one row per synced item (task, list, card, stack, board meta…).
-- Last writer wins on the client's `updated_at` (ms since epoch); a stale
-- write is skipped by the trigger below. Deletes are tombstones (deleted).
-- `server_updated_at` is set by the server and drives incremental pulls.
-- ---------------------------------------------------------------------------
create table public.sync_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  app text not null,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{0,31}$'),
  id text not null check (char_length(id) between 1 and 64),
  data jsonb,
  deleted boolean not null default false,
  updated_at bigint not null,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, app, kind, id),
  foreign key (user_id, app) references public.app_states (user_id, app) on delete cascade,
  constraint sync_items_data_size check (data is null or pg_column_size(data) <= 1048576)
);
create index sync_items_pull_idx on public.sync_items (user_id, app, server_updated_at);
alter table public.sync_items enable row level security;

grant select, insert, update, delete on public.sync_items to authenticated;

create policy "sync_items: read own" on public.sync_items
  for select to authenticated
  using ((select auth.uid()) = user_id and private.can_sync(app));

create policy "sync_items: add own" on public.sync_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id and private.can_sync(app));

create policy "sync_items: update own" on public.sync_items
  for update to authenticated
  using ((select auth.uid()) = user_id and private.can_sync(app))
  with check ((select auth.uid()) = user_id and private.can_sync(app));

-- Lets a person wipe their own synced data (e.g. "start fresh" after deleting an app's data).
create policy "sync_items: delete own" on public.sync_items
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create function private.sync_items_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Keep the newer edit: skip writes older than what is stored.
    if new.updated_at < old.updated_at then
      return null;
    end if;
    -- The row's identity never changes.
    new.user_id := old.user_id;
    new.app := old.app;
    new.kind := old.kind;
    new.id := old.id;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger sync_items_before_write
  before insert or update on public.sync_items
  for each row execute function private.sync_items_before_write();

-- ---------------------------------------------------------------------------
-- Storage: large documents (vibeboard board contents with embedded images)
-- go in the private `sync` bucket at <user_id>/<app>/<file>.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sync', 'sync', false, 26214400, array['application/json'])
on conflict (id) do nothing;

create policy "sync bucket: read own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'sync'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.can_sync((storage.foldername(name))[2])
  );

create policy "sync bucket: add own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'sync'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.can_sync((storage.foldername(name))[2])
  );

create policy "sync bucket: update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'sync'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.can_sync((storage.foldername(name))[2])
  )
  with check (
    bucket_id = 'sync'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.can_sync((storage.foldername(name))[2])
  );

create policy "sync bucket: delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'sync'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
