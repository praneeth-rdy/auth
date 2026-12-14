-- Daily clean-up of accounts and per-app data whose 30-day grace has passed.
-- The purge Edge Function does the work (it removes Storage files through the
-- Storage API, which SQL can't do safely). It is idempotent and only acts on
-- what is due, so the call carries no secret.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Daily at 03:17 UTC.
select cron.schedule(
  'purge-deleted-accounts',
  '17 3 * * *',
  $$ select net.http_post(
       url := 'https://hmvxrfhmjyzmqrkxyphv.supabase.co/functions/v1/purge',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
