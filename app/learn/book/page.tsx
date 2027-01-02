import { redirect } from 'next/navigation';
import Reader from '@/components/book/Reader';
import { chapterOfPage, isOpen, type Chapter } from '@/lib/book/chapters';
import { unlockedChapters } from '@/lib/book/release';
import { hasLearnerPlus } from '@/lib/learnerPlus';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export default async function BookReaderPage({ searchParams }: { searchParams: { page?: string } }) {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [chapters, subscription] = await Promise.all([
    supabase.from('book_chapters').select('id, title, order, is_free, content_ref').order('order'),
    supabase
      .from('subscriptions')
      .select('status, started_at, next_billing_date')
      .eq('learner_id', user.id)
      .maybeSingle(),
  ]);
  const list = (chapters.data ?? []) as Chapter[];
  const unlocked = unlockedChapters(subscription.data);
  const page = Number(searchParams.page) || 1;
  const chapter = chapterOfPage(list, page);
  if (!chapter || !isOpen(chapter, unlocked)) redirect('/learn?tab=book');

  return (
    <Reader
      learnerId={user.id}
      chapters={list}
      unlocked={unlocked}
      subscribed={hasLearnerPlus(subscription.data)}
      startPage={page}
    />
  );
}
