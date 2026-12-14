begin;

-- Re-register the named job so databases with the lifecycle functions pick up the schedule.
create extension if not exists pg_cron;
select cron.schedule(
  'atendhub-close-idle-conversations',
  '*/5 * * * *',
  'select public.atendhub_close_idle_conversations()'
);

commit;
