-- Learner to-do list (Home card + "New to-do" sheet).
-- photo_url holds the storage object path inside the private todo-photos bucket
-- (signed on read), never a public URL.

create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.users(id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 300),
  due_date date not null,
  due_time time,
  note text check (note is null or char_length(note) <= 1000),
  photo_url text,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists todos_learner_open_idx
  on public.todos (learner_id, completed, due_date);

alter table public.todos enable row level security;

create policy "todos_owns_row" on public.todos
  for all
  using (learner_id = (select auth.uid()))
  with check (learner_id = (select auth.uid()));

-- Private bucket for the optional photo on a to-do. Objects live under {learner_id}/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('todo-photos', 'todo-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "todo_photos_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "todo_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "todo_photos_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'todo-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
