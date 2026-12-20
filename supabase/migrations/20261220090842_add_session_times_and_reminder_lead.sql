alter table public.daily_plans
  add column if not exists remind boolean not null default false,
  add column if not exists remind_set_at timestamptz,
  add column if not exists reminder_sent_at timestamptz;

alter table public.users
  add column if not exists reminder_lead_minutes integer not null default 30;

alter table public.users
  drop constraint if exists users_reminder_lead_minutes_check;
alter table public.users
  add constraint users_reminder_lead_minutes_check check (reminder_lead_minutes in (10, 30, 60));

create index if not exists daily_plans_session_reminders_idx
  on public.daily_plans (plan_date)
  where remind = true and completed = false and reminder_sent_at is null;
