-- Admin panel hardening, after review (see docs/DECISIONS.md, 2026-12-22).
-- 1. Per-app metrics functions move to the private schema, so a new app's
--    function can never be exposed through the Data API by mistake. They are
--    found as private.admin_metrics_<app>(uuid).
-- 2. Bad synced data can't break the admin pages: metrics errors are caught.
-- 3. has_password comes from the stored password, not user-editable metadata.
-- 4. Search matches the text literally (no LIKE wildcards); pages are clamped.
-- 5. admin_user says whether the account is suspended even while deletion is
--    pending, or if only the suspension row is left.

drop function public.admin_metrics_nxt(uuid);
drop function public.admin_metrics_remember(uuid);

create function private.admin_metrics_nxt(p_user uuid)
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
  activity as (
    select d.key as day, d.value
    from items i,
         lateral (
           select key, value from jsonb_each_text(case when jsonb_typeof(i.data -> 'log') = 'object' then i.data -> 'log' else '{}'::jsonb end)
           union all
           select key, value from jsonb_each_text(case when jsonb_typeof(i.data -> 'imported') = 'object' then i.data -> 'imported' else '{}'::jsonb end)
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
    where pg_input_is_valid(day, 'date')
      and day ~ '^\d{4}-\d{2}-\d{2}$'
      and value ~ '^\d{1,9}$'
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
      jsonb_build_object('value', (select count(*) from items where kind = 'task' and (data -> 'done') is distinct from 'true'::jsonb), 'label', 'open'),
      jsonb_build_object('value', (select count(*) from items where kind = 'list'), 'label', 'lists')
    ),
    'line', format('Streak: %s %s', (select n from streak), case when (select n from streak) = 1 then 'day' else 'days' end)
  );
$$;

create function private.admin_metrics_remember(p_user uuid)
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
    from items i,
         jsonb_array_elements(case when jsonb_typeof(i.data -> 'entries') = 'array' then i.data -> 'entries' else '[]'::jsonb end) e
    where i.kind = 'log'
      and jsonb_typeof(e -> 't') = 'number'
      and (e ->> 't')::numeric >= extract(epoch from now() - interval '7 days') * 1000
      and not (case when jsonb_typeof(i.data -> 'undone') = 'array' then i.data -> 'undone' else '[]'::jsonb end) ? ((e ->> 't') || '|' || (e ->> 'c'))
  )
  select jsonb_build_object(
    'main', 'card',
    'numbers', jsonb_build_array(
      jsonb_build_object('value', (select count(*) from items where kind = 'stack'), 'label', 'stacks'),
      jsonb_build_object('value', (select count(*) from items where kind = 'card'), 'label', 'cards'),
      jsonb_build_object('value', (
        select count(*) from items
        where kind = 'card'
          and (data -> 'retired') is distinct from 'true'::jsonb
          and (case when jsonb_typeof(data -> 'due') = 'number' then (data ->> 'due')::numeric else 0 end)
              < extract(epoch from date_trunc('day', now()) + interval '1 day') * 1000
      ), 'label', 'due today')
    ),
    'line', format('Reviews in last 7 days: %s', (select n from reviews))
  );
$$;

revoke all on function private.admin_metrics_nxt(uuid) from public, anon, authenticated;
revoke all on function private.admin_metrics_remember(uuid) from public, anon, authenticated;

-- Looks up private.admin_metrics_<app>; errors become {"error": true}.
create or replace function private.admin_app_metrics(p_app text, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if p_app !~ '^[a-z][a-z0-9_]{0,40}$' then
    return null;
  end if;
  begin
    if to_regprocedure(format('private.admin_metrics_%s(uuid)', p_app)) is not null then
      execute format('select private.%I($1)', 'admin_metrics_' || p_app) into result using p_user;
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
  exception when others then
    return jsonb_build_object('error', true);
  end;
end;
$$;

create or replace function private.admin_main_kind(p_app text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  main text;
begin
  if p_app ~ '^[a-z][a-z0-9_]{0,40}$' and to_regprocedure(format('private.admin_metrics_%s(uuid)', p_app)) is not null then
    begin
      execute format('select private.%I($1) ->> ''main''', 'admin_metrics_' || p_app) into main
        using '00000000-0000-0000-0000-000000000000'::uuid;
    exception when others then
      main := null;
    end;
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

-- Literal, case-insensitive search; page clamped.
create or replace function public.admin_users(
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
  with params as (
    select lower(nullif(btrim(p_search), '')) as q, least(greatest(coalesce(p_page, 1), 1), 1000000) as page
  ),
  base as (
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
    select b.*
    from base b, params
    where (params.q is null
           or strpos(lower(coalesce(b.email, '')), params.q) > 0
           or strpos(lower(coalesce(b.name, '')), params.q) > 0)
      and (p_status is null or p_status = '' or b.status = p_status)
      and (p_app is null or p_app = '' or p_app = any (b.apps))
      and (p_provider is null or p_provider = '' or p_provider = any (b.providers))
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'all', (select count(*) from auth.users),
    'page', (select page from params),
    'per_page', 25,
    'apps', coalesce((select jsonb_agg(distinct s.app) from public.app_states s), '[]'::jsonb),
    'providers', coalesce((select jsonb_agg(distinct i.provider) from auth.identities i), '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select * from filtered
        order by created_at desc
        limit 25 offset ((select page from params) - 1)::bigint * 25
      ) r
    ), '[]'::jsonb)
  );
$$;

create or replace function public.admin_user(p_id uuid)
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
    'has_password', coalesce(u.encrypted_password, '') <> '',
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed_at', u.email_confirmed_at,
    'status', private.admin_status(p.delete_after, u.banned_until, u.email_confirmed_at),
    'suspended', (u.banned_until is not null and u.banned_until > now())
                 or exists (select 1 from private.suspensions x where x.user_id = u.id and (x.until is null or x.until > now())),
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

-- create or replace keeps the earlier grants (service_role only); restate them.
revoke all on function public.admin_users(text, text, text, text, int) from public, anon, authenticated;
grant execute on function public.admin_users(text, text, text, text, int) to service_role;
revoke all on function public.admin_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_user(uuid) to service_role;
