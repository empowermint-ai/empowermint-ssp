'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import UpgradeDialog from '@/components/learnerPlus/UpgradeDialog';
import { isOpen, pageRange, type Chapter } from '@/lib/book/chapters';
import { unlockedChapters, type BookSubscription } from '@/lib/book/release';
import { hasLearnerPlus } from '@/lib/learnerPlus';
import { supabase } from '@/lib/supabaseClient';

interface Progress {
  chapter_id: number;
  last_page: number;
  updated_at: string;
  completed_at: string | null;
}

/** Learn > Book: the chapter list. The server decides again, page by page, what may be read. */
export default function BookChapters({ learnerId }: { learnerId: string }) {
  const t = useTranslations('book');
  const [data, setData] = useState<{
    chapters: Chapter[];
    subscription: BookSubscription | null;
    progress: Progress[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const [chapters, subscription, progress] = await Promise.all([
      supabase.from('book_chapters').select('id, title, order, is_free, content_ref').order('order'),
      supabase
        .from('subscriptions')
        .select('status, started_at, next_billing_date')
        .eq('learner_id', learnerId)
        .maybeSingle(),
      supabase
        .from('reading_progress')
        .select('chapter_id, last_page, updated_at, completed_at')
        .eq('learner_id', learnerId)
        .order('updated_at', { ascending: false }),
    ]);
    if (!chapters.data?.length || subscription.error) return setFailed(true);
    setData({ chapters: chapters.data, subscription: subscription.data, progress: progress.data ?? [] });
  }, [learnerId]);

  useEffect(() => {
    load();
  }, [load]);

  if (failed) {
    return (
      <div className="neu-raised rounded-neu-md px-[18px] py-[22px] text-center">
        <p className="font-body text-[13px] text-text-muted">{t('loadError')}</p>
        <button type="button" className="mt-2 font-heading text-[13px] font-bold text-orange-text" onClick={load}>
          {t('retry')}
        </button>
      </div>
    );
  }
  if (!data) return <div className="neu-raised h-[320px] animate-pulse rounded-neu-md" />;

  const unlocked = unlockedChapters(data.subscription);
  const subscribed = hasLearnerPlus(data.subscription);
  const recent = data.progress.find((p) =>
    data.chapters.some((c) => c.id === p.chapter_id && isOpen(c, unlocked))
  );

  return (
    <>
      <div className="mb-4">
        <h2 dir="ltr" className="font-heading text-[17px] font-bold text-text-primary rtl:text-right">
          mastering your studies
        </h2>
        <Link
          href={`/learn/book?page=${recent?.last_page ?? 1}`}
          className="neu-raised-accent mt-3 block rounded-full py-4 text-center font-heading text-[14px] font-bold text-black"
        >
          {recent ? t('continue', { page: recent.last_page }) : t('start')}
        </Link>
      </div>

      <ol className="flex flex-col gap-[10px]">
        {data.chapters.map((chapter) => {
          const open = isOpen(chapter, unlocked);
          const [first, last] = pageRange(chapter);
          const read = data.progress.find((p) => p.chapter_id === chapter.id);
          const at = read?.last_page;
          const finished = !!read?.completed_at;
          const done = finished ? 100 : at ? Math.round(((at - first + 1) / (last - first + 1)) * 100) : 0;
          const row = (
            <>
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-field text-text-muted">
                {open ? (
                  <span className="font-heading text-[13px] font-bold text-text-primary">{chapter.order}</span>
                ) : (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
                    <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                  </svg>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span dir="ltr" className="block font-heading text-[14px] font-bold text-text-primary rtl:text-right">
                  {chapter.title}
                </span>
                {!open && (
                  <span className="mt-0.5 block font-body text-[12px] text-text-muted">
                    {subscribed ? t('monthly') : t('unlockPlus')}
                  </span>
                )}
                {open && done > 0 && (
                  <span className="mt-2 block h-[3px] rounded-full bg-field">
                    <span
                      className={`block h-full rounded-full ${finished ? 'bg-[#00665E]' : 'bg-orange'}`}
                      style={{ width: `${done}%` }}
                    />
                  </span>
                )}
              </span>
              {chapter.is_free && (
                <span className="rounded-full bg-field px-2.5 py-1 font-heading text-[11px] font-bold text-text-primary">
                  {t('free')}
                </span>
              )}
            </>
          );
          const shape = 'neu-raised flex items-center gap-3 rounded-neu-md px-[14px] py-[13px]';
          return (
            <li key={chapter.id}>
              {open ? (
                <Link href={`/learn/book?page=${at ?? (chapter.order === 1 ? 1 : first)}`} className={shape}>
                  {row}
                </Link>
              ) : subscribed ? (
                <div className={shape}>{row}</div>
              ) : (
                <button type="button" className={`${shape} w-full text-left rtl:text-right`} aria-haspopup="dialog" onClick={() => setUpgrading(true)}>
                  {row}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {upgrading && <UpgradeDialog onClose={() => setUpgrading(false)} />}
    </>
  );
}
