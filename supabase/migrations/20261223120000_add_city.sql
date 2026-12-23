-- Learner city, optional, for later use. City only: no suburb, street address or coordinates.
-- Additive and safe to run on a live table (nullable). Run it BEFORE deploying the code that
-- reads it: without the column the birthday and city fields are hidden.
--
-- ROLLBACK:
--   alter table public.users drop constraint users_city_length;
--   alter table public.users drop column city;

alter table public.users add column if not exists city text;

alter table public.users drop constraint if exists users_city_length;
alter table public.users add constraint users_city_length check (city is null or char_length(btrim(city)) between 1 and 60);
