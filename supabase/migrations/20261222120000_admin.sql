-- Admin panel (admin.praneeth-rdy.com). See docs/DATABASE.md, "Admin".
--
-- Who is an admin: auth.users.raw_app_meta_data.roles contains "admin".
-- app_metadata can only be changed with the service key, never by the user.
-- The role is granted once, by hand (docs/SETUP.md), not in this file.
--
-- Everything below is read or changed only by the `admin` Edge Function,
-- which checks the caller's admin role on every request and runs with the
-- service key. The functions are not callable by anon or signed-in users.
--
-- Free tier (500 MB): no event, trace or audit tables. Every figure is
-- counted from existing tables when asked. Only metadata leaves the
-- database: counts, dates and sizes, never task, card or board content.

-- ---------------------------------------------------------------------------
-- Suspensions: the end date (null = until unsuspended) and an optional
-- private reason. Supabase's own ban (auth.users.banned_until) blocks
-- sign-in; this row adds the reason and lets sync stop at once.
-- ---------------------------------------------------------------------------
create table private.suspensions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  until timestamptz,
  reason text check (reason is null or char_length(reason) <= 200)
);
alter table private.suspensions enable row level security;

-- can_sync (security invoker) needs to see whether the caller is suspended.
-- Only these two columns, only their own row; the reason stays admin-only.
-- The private schema is not exposed by the Data API.
grant select (user_id, until) on private.suspensions to authenticated;
create policy "suspensions: own status" on private.suspensions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function private.can_sync(p_app text)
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
  )
  and not exists (
    select 1
    from private.suspensions x
    where x.user_id = (select auth.uid())
      and (x.until is null or x.until > now())
  );
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- An account's status, in the order the admin panel shows them.
create function private.admin_status(
  p_delete_after timestamptz, p_banned_until timestamptz, p_confirmed_at timestamptz
) returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_delete_after is not null then 'pending'
    when p_banned_until is not null and p_banned_until > now() then 'suspended'
    when p_confirmed_at is null then 'unverified'
    else 'active'
  end;
$$;

-- Bytes an app's data takes for one user, or for everyone (p_user null):
-- its rows plus its Storage files (sizes from file metadata, never content).
create function private.admin_app_bytes(p_app text, p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select sum(pg_column_size(s.*))
              from public.sync_items s
              where s.app = p_app and (p_user is null or s.user_id = p_user)), 0)
    + coalesce((select sum((o.metadata ->> 'size')::bigint)
                from storage.objects o
                where o.bucket_id = 'sync'
                  and (storage.foldername(o.name))[2] = p_app
                  and (p_user is null or (storage.foldername(o.name))[1] = p_user::text)), 0);
$$;

-- Per-app numbers for one user. An app may define
-- public.admin_metrics_<app>(uuid) returning
--   {"main": "<kind>", "numbers": [{"value", "label"}], "line"?: "<text>"}
-- ("main" is the item kind the overview counts, e.g. "task"). Without one,
-- every stored item type is counted ("12 boards").
create function private.admin_app_metrics(p_app text, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  fn regprocedure;
  result jsonb;
begin
  if p_app !~ '^[a-z][a-z0-9_]{0,40}$' then
    return null;
  end if;
  fn := to_regprocedure(format('public.admin_metrics_%s(uuid)', p_app));
  if fn is not null then
    execute format('select public.%I($1)', 'admin_metrics_' || p_app) into result using p_user;
    return result;
  end if;
  return jsonb_build_object('numbers', coalesce((
    select jsonb_agg(jsonb_build_object('value', n, 'label', replace(kind, '_', ' ') || 's') order by n desc)
    from (
      select s.kind, count(*) as n
      from public.sync_items s
      where s.user_id = p_user and s.app = p_app and not s.deleted
      group by s.kind
    ) k
  ), '[]'::jsonb));
end;
$$;

revoke all on function private.admin_status(timestamptz, timestamptz, timestamptz) from public;
revoke all on function private.admin_app_bytes(text, uuid) from public;
revoke all on function private.admin_app_metrics(text, uuid) from public;

-- The item kind the overview counts for an app: the "main" its metrics
-- function names, else its most common kind.
create function private.admin_main_kind(p_app text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  main text;
begin
  if p_app ~ '^[a-z][a-z0-9_]{0,40}$' and to_regprocedure(format('public.admin_metrics_%s(uuid)', p_app)) is not null then
    execute format('select public.%I($1) ->> ''main''', 'admin_metrics_' || p_app) into main
      using '00000000-0000-0000-0000-000000000000'::uuid;
  end if;
  if main is null then
    select s.kind into main
    from public.sync_items s
    where s.app = p_app and not s.deleted
    group by s.kind
    order by count(*) desc
    limit 1;
  end if;
  return main;
end;
$$;
revoke all on function private.admin_main_kind(text) from public;

-- ---------------------------------------------------------------------------
-- Read functions for the admin Edge Function (service role only)
-- ---------------------------------------------------------------------------

-- Overview: counted from auth.users, auth.identities, profiles, app_states,
-- sync_items and Storage metadata when the page loads.
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'total', count(*),
    'new_30d', count(*) filter (where u.created_at > now() - interval '30 days'),
    'signed_in_30d', count(*) filter (where u.last_sign_in_at > now() - interval '30 days'),
    'unverified', count(*) filter (where u.email_confirmed_at is null),
    'suspended', count(*) filter (where u.banned_until > now()),
    'pending', count(*) filter (where p.delete_after is not null)
  )
  into result
  from auth.users u
  left join public.profiles p on p.id = u.id;

  result := result || jsonb_build_object(
    'weeks', (
      select jsonb_agg(jsonb_build_object('week', w.week, 'count', coalesce(c.n, 0)) order by w.week)
      from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') as w(week)
      left join (
        select date_trunc('week', created_at) as week, count(*) as n
        from auth.users
        where created_at >= date_trunc('week', now()) - interval '11 weeks'
        group by 1
      ) c on c.week = w.week
    ),
    'providers', coalesce((
      select jsonb_agg(jsonb_build_object('provider', provider, 'count', n) order by n desc)
      from (select provider, count(*) as n from auth.identities group by provider) i
    ), '[]'::jsonb),
    'db_bytes', pg_database_size(current_database()),
    'apps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'app', a.app,
        'users', a.users,
        'last_sync', a.last_sync,
        'bytes', private.admin_app_bytes(a.app, null),
        'main', a.main,
        'items', (
          select count(*)
          from public.sync_items s
          where s.app = a.app and s.kind = a.main and not s.deleted
        )
      ) order by a.users desc)
      from (
        select app,
               count(*) filter (where deleted_at is null) as users,
               max(last_synced_at) as last_sync,
               private.admin_main_kind(app) as main
        from public.app_states
        group by app
      ) a
    ), '[]'::jsonb)
  );
  return result;
end;
$$;

-- One page of users (25), newest first. Search by name or email; filter by
-- status, app and sign-in method. Returns the total too.
create function public.admin_users(
  p_search text default null,
  p_status text default null,
  p_app text default null,
  p_provider text default null,
  p_page int default 1
) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select
      u.id,
      u.email,
      coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', '')) as name,
      u.created_at,
      u.last_sign_in_at,
      private.admin_status(p.delete_after, u.banned_until, u.email_confirmed_at) as status,
      coalesce((select array_agg(distinct i.provider order by i.provider) from auth.identities i where i.user_id = u.id), '{}') as providers,
      coalesce((select array_agg(s.app order by s.app) from public.app_states s where s.user_id = u.id and s.deleted_at is null), '{}') as apps
    from auth.users u
    left join public.profiles p on p.id = u.id
  ),
  filtered as (
    select *
    from base b
    where (p_search is null or p_search = ''
           or b.email ilike '%' || p_search || '%'
           or b.name ilike '%' || p_search || '%')
      and (p_status is null or p_status = '' or b.status = p_status)
      and (p_app is null or p_app = '' or p_app = any (b.apps))
      and (p_provider is null or p_provider = '' or p_provider = any (b.providers))
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'all', (select count(*) from auth.users),
    'page', greatest(p_page, 1),
    'per_page', 25,
    'apps', coalesce((select jsonb_agg(distinct s.app) from public.app_states s), '[]'::jsonb),
    'providers', coalesce((select jsonb_agg(distinct i.provider) from auth.identities i), '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select * from filtered
        order by created_at desc
        limit 25 offset (greatest(p_page, 1) - 1) * 25
      ) r
    ), '[]'::jsonb)
  );
$$;

-- One user: account facts, suspension, deletion and per-app metadata.
create function public.admin_user(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'name', coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), nullif(u.raw_user_meta_data ->> 'name', '')),
    'has_password', coalesce((u.raw_user_meta_data ->> 'has_password')::boolean, false),
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed_at', u.email_confirmed_at,
    'status', private.admin_status(p.delete_after, u.banned_until, u.email_confirmed_at),
    'is_admin', coalesce(u.raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin',
    'providers', coalesce((select jsonb_agg(distinct i.provider) from auth.identities i where i.user_id = u.id), '[]'::jsonb),
    'sessions', (select count(*) from auth.sessions x where x.user_id = u.id and (x.not_after is null or x.not_after > now())),
    'banned_until', u.banned_until,
    'suspension', (select jsonb_build_object('until', x.until, 'reason', x.reason) from private.suspensions x where x.user_id = u.id),
    'delete_after', p.delete_after,
    'apps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'app', s.app,
        'first_synced_at', s.first_synced_at,
        'last_synced_at', s.last_synced_at,
        'deleted_at', s.deleted_at,
        'bytes', private.admin_app_bytes(s.app, u.id),
        'metrics', private.admin_app_metrics(s.app, u.id)
      ) order by s.app)
      from public.app_states s
      where s.user_id = u.id
    ), '[]'::jsonb)
  )
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- Write helpers for the admin Edge Function (service role only)
-- ---------------------------------------------------------------------------

create function public.admin_set_suspension(p_id uuid, p_until timestamptz, p_reason text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.suspensions (user_id, until, reason)
  values (p_id, p_until, nullif(btrim(p_reason), ''))
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason;
$$;

create function public.admin_clear_suspension(p_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from private.suspensions where user_id = p_id;
$$;

-- Signs a user out on every device: removes their sessions (refresh tokens
-- go with them). Access tokens already issued end within the hour.
create function public.admin_sign_out(p_id uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n int;
begin
  delete from auth.sessions where user_id = p_id;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Per-app metrics. Numbers only, computed in the database; no content is
-- returned. A new app can add public.admin_metrics_<app>(uuid) the same way.
-- ---------------------------------------------------------------------------

-- nxt: tasks, open tasks, lists; current streak in days (finished tasks and
-- habit checks, alive while yesterday counts), as in the app.
create function public.admin_metrics_nxt(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with items as (
    select kind, data
    from public.sync_items
    where user_id = p_user and app = 'nxt' and not deleted
  ),
  -- A day counts when a task was finished on any device (own or imported
  -- counts) or a habit that still exists was checked, as in the app.
  -- Day keys are the app's local dates (YYYY-MM-DD).
  activity as (
    select d.key as day, d.value
    from items i,
         lateral (
           select key, value from jsonb_each_text(coalesce(i.data -> 'log', '{}'::jsonb))
           union all
           select key, value from jsonb_each_text(coalesce(i.data -> 'imported', '{}'::jsonb))
         ) d
    where i.kind = 'done'
    union all
    select split_part(h.id, ':', 2), h.data ->> 'count'
    from public.sync_items h
    where h.user_id = p_user and h.app = 'nxt' and h.kind = 'habit_day' and not h.deleted
      and exists (select 1 from items x where x.kind = 'habit' and x.data ->> 'id' = split_part(h.id, ':', 1))
  ),
  days as (
    select distinct day::date as day
    from activity
    where day ~ '^\d{4}-\d{2}-\d{2}$'
      and value ~ '^\d+$'
      and value::int > 0
  ),
  start as (
    select case when exists (select 1 from days where day = current_date) then current_date else current_date - 1 end as s
  ),
  run as (
    select day, row_number() over (order by day desc) as rn
    from days, start
    where day <= start.s
  ),
  streak as (
    select count(*)::int as n
    from run, start
    where run.day = start.s - (run.rn - 1)::int
  )
  select jsonb_build_object(
    'main', 'task',
    'numbers', jsonb_build_array(
      jsonb_build_object('value', (select count(*) from items where kind = 'task'), 'label', 'tasks'),
      jsonb_build_object('value', (select count(*) from items where kind = 'task' and not coalesce((data ->> 'done')::boolean, false)), 'label', 'open'),
      jsonb_build_object('value', (select count(*) from items where kind = 'list'), 'label', 'lists')
    ),
    'line', format('Streak: %s %s', (select n from streak), case when (select n from streak) = 1 then 'day' else 'days' end)
  );
$$;

-- remember: stacks, cards, cards due today (UTC, retired cards excluded),
-- reviews in the last 7 days (undone reviews excluded).
create function public.admin_metrics_remember(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with items as (
    select kind, data
    from public.sync_items
    where user_id = p_user and app = 'remember' and not deleted
  ),
  reviews as (
    select count(*) as n
    from items i, jsonb_array_elements(coalesce(i.data -> 'entries', '[]'::jsonb)) e
    where i.kind = 'log'
      and (e ->> 't')::bigint >= (extract(epoch from now() - interval '7 days') * 1000)::bigint
      and not coalesce(i.data -> 'undone', '[]'::jsonb) ? ((e ->> 't') || '|' || (e ->> 'c'))
  )
  select jsonb_build_object(
    'main', 'card',
    'numbers', jsonb_build_array(
      jsonb_build_object('value', (select count(*) from items where kind = 'stack'), 'label', 'stacks'),
      jsonb_build_object('value', (select count(*) from items where kind = 'card'), 'label', 'cards'),
      jsonb_build_object('value', (
        select count(*) from items
        where kind = 'card'
          and not coalesce((data ->> 'retired')::boolean, false)
          and coalesce((data ->> 'due')::bigint, 0) < (extract(epoch from date_trunc('day', now()) + interval '1 day') * 1000)::bigint
      ), 'label', 'due today')
    ),
    'line', format('Reviews in last 7 days: %s', (select n from reviews))
  );
$$;

-- ---------------------------------------------------------------------------
-- Only the service role (the admin Edge Function) may call these.
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.admin_overview()',
    'public.admin_users(text, text, text, text, int)',
    'public.admin_user(uuid)',
    'public.admin_set_suspension(uuid, timestamptz, text)',
    'public.admin_clear_suspension(uuid)',
    'public.admin_sign_out(uuid)',
    'public.admin_metrics_nxt(uuid)',
    'public.admin_metrics_remember(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
