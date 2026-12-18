-- Runs the to-do reminder sender every 5 minutes. NOT a migration: it holds the app
-- address and the cron secret, so fill in the secret (the PUSH_CRON_SECRET value in Vercel)
-- and run it once in the Supabase SQL editor AFTER the app is deployed.
--
-- To stop it:  select cron.unschedule('todo-reminders-5min');

select cron.schedule(
  'todo-reminders-5min',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://empowermint-ssp.vercel.app/api/cron/todo-reminders',
    headers := jsonb_build_object('Authorization', 'Bearer <PUSH_CRON_SECRET>')
  ) as request_id;
  $$
);
