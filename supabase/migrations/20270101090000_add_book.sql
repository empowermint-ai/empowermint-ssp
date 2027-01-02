-- The book in Learn > Book. Page images live in the private book-pages bucket, which has no
-- storage policy on purpose: only the server can read it, and it hands pages out one at a time.

create table if not exists public.book_chapters (
  id smallint primary key,
  title text not null,
  "order" smallint not null unique,
  is_free boolean not null default false,
  -- First and last page of the book in this chapter, e.g. '15-17'.
  content_ref text not null
);

create table if not exists public.reading_progress (
  learner_id uuid not null references public.users(id) on delete cascade,
  chapter_id smallint not null references public.book_chapters(id) on delete cascade,
  last_page smallint not null,
  updated_at timestamptz not null default now(),
  primary key (learner_id, chapter_id)
);

create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.users(id) on delete cascade,
  chapter_id smallint not null references public.book_chapters(id) on delete cascade,
  page smallint not null,
  -- Rectangles as fractions of the page: [[x, y, width, height], ...]
  range jsonb not null check (jsonb_typeof(range) = 'array' and pg_column_size(range) < 8000),
  color text not null check (color in ('yellow', 'orange')),
  created_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.users(id) on delete cascade,
  chapter_id smallint not null references public.book_chapters(id) on delete cascade,
  page smallint not null,
  created_at timestamptz not null default now(),
  unique (learner_id, page)
);

create index if not exists highlights_learner_page_idx on public.highlights (learner_id, page);

alter table public.book_chapters enable row level security;
alter table public.reading_progress enable row level security;
alter table public.highlights enable row level security;
alter table public.bookmarks enable row level security;

create policy "book_chapters_read" on public.book_chapters
  for select to authenticated using (true);

create policy "reading_progress_owns_row" on public.reading_progress
  for all using (learner_id = (select auth.uid())) with check (learner_id = (select auth.uid()));
create policy "highlights_owns_row" on public.highlights
  for all using (learner_id = (select auth.uid())) with check (learner_id = (select auth.uid()));
create policy "bookmarks_owns_row" on public.bookmarks
  for all using (learner_id = (select auth.uid())) with check (learner_id = (select auth.uid()));

insert into public.book_chapters (id, title, "order", is_free, content_ref) values
  (1, 'the outcomes', 1, true, '1-14'),
  (2, 'setting the scene', 2, false, '15-17'),
  (3, 'about me', 3, false, '18-24'),
  (4, 'preface', 4, false, '25-29'),
  (5, 'the beginning', 5, false, '30-35'),
  (6, 'the mindset', 6, false, '36-43'),
  (7, 'more on mindset', 7, false, '44-46'),
  (8, 'the preparation', 8, false, '47-51'),
  (9, 'brain foods', 9, false, '52-58'),
  (10, 'the how', 10, false, '59-69'),
  (11, 'a learning method', 11, false, '70-74'),
  (12, 'habit change', 12, false, '75-78'),
  (13, 'pressure', 13, false, '79-84'),
  (14, 'exam techniques', 14, false, '85-92'),
  (15, 'the end…or is this just the beginning?', 15, false, '93-95'),
  (16, 'the study timetable', 16, false, '96-100'),
  (17, 'references', 17, false, '101-102'),
  (18, 'about the author', 18, false, '103-106')
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-pages', 'book-pages', false, 2097152, array['image/jpeg', 'application/json'])
on conflict (id) do nothing;
