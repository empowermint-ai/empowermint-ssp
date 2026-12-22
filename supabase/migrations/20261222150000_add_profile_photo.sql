-- Optional profile photo, shown in the orange circle on the Profile screen.
-- Additive and safe to run on a live table: existing rows get null (the circle keeps
-- showing the learner's initial). The app works without this migration: the photo
-- option simply fails gracefully until it has been run.
--
-- NOT applied automatically. Run it yourself (Supabase SQL editor or
-- `supabase db push`) when you are ready.
--
-- Privacy: the bucket is PRIVATE and each learner can only read, write or delete
-- objects inside their own folder ({learner_id}/...). Nobody else, including other
-- learners, can see a photo. The same pattern as the to-do photos.
--
-- ROLLBACK:
--   drop policy "avatars_select_own" on storage.objects;
--   drop policy "avatars_insert_own" on storage.objects;
--   drop policy "avatars_delete_own" on storage.objects;
--   delete from storage.objects where bucket_id = 'avatars';
--   delete from storage.buckets where id = 'avatars';
--   alter table public.users drop column avatar_path;

alter table public.users
  add column if not exists avatar_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

create policy "avatars_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
