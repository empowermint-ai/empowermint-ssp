-- last_page moves backwards when a learner rereads, so finishing a chapter is kept on its own.
alter table public.reading_progress add column if not exists completed_at timestamptz;

update public.reading_progress p set completed_at = p.updated_at
from public.book_chapters c
where c.id = p.chapter_id and p.completed_at is null and p.last_page = split_part(c.content_ref, '-', 2)::int;
