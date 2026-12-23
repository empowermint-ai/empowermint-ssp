-- Birthday celebration on Today's Plan.
-- Day and month only, deliberately: most learners are minors, and a yearly celebration does not
-- need a birth year. Both are optional.
-- Additive and safe to run on a live table (all columns are nullable). Until it is run, the app
-- simply hides the birthday field, prompt and celebration.
--
-- ROLLBACK:
--   alter table public.users drop constraint users_birthday_valid;
--   alter table public.users drop column birth_day, drop column birth_month,
--     drop column birthday_prompt_dismissed_at;

alter table public.users
  add column if not exists birth_day integer,
  add column if not exists birth_month integer,
  add column if not exists birthday_prompt_dismissed_at timestamptz;

-- Both or neither, and a date that exists (29 February is allowed).
alter table public.users drop constraint if exists users_birthday_valid;
alter table public.users add constraint users_birthday_valid check (
  (birth_day is null and birth_month is null)
  or (
    birth_day is not null
    and birth_month is not null
    and birth_month between 1 and 12
    and birth_day between 1 and
      case when birth_month = 2 then 29 when birth_month in (4, 6, 9, 11) then 30 else 31 end
  )
);
