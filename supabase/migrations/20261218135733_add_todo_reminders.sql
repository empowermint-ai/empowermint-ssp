-- Optional "Remind me" on a to-do: one push shortly before its time.
-- remind is the learner's opt-in; reminder_sent_at makes sure it is sent once.
--
-- ROLLBACK:
--   drop index public.todos_pending_reminder_idx;
--   alter table public.todos drop column remind, drop column reminder_sent_at;

alter table public.todos
  add column if not exists remind boolean not null default false,
  add column if not exists reminder_sent_at timestamptz;

-- The reminder sender only ever looks at open, timed, opted-in tasks that have not been reminded yet.
create index if not exists todos_pending_reminder_idx
  on public.todos (due_date)
  where remind = true and completed = false and reminder_sent_at is null and due_time is not null;
