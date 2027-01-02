'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import UpgradeDialog from '@/components/learnerPlus/UpgradeDialog';
import BookPage, { loadPage, type Colour, type Highlight, type Paper } from '@/components/book/BookPage';
import { LAST_PAGE, chapterOfPage, isOpen, pageRange, type Chapter } from '@/lib/book/chapters';
import type { Rect } from '@/lib/book/highlight';
import { PLAN_HREF } from '@/lib/learnerPlus';
import { supabase } from '@/lib/supabaseClient';

const MODE_KEY = 'ssp_book_mode';
const PAPER_KEY = 'ssp_book_paper';

const PAPERS: Record<Paper, { swatch: string; screen: string; label: 'warmPaper' | 'whitePaper' | 'nightPaper' }> = {
  warm: { swatch: '#F4E9D2', screen: '#FBF7EE', label: 'warmPaper' },
  white: { swatch: '#FFFFFF', screen: '#FFFFFF', label: 'whitePaper' },
  night: { swatch: '#121212', screen: '#121212', label: 'nightPaper' },
};

const Icon = ({ d, filled }: { d: string; filled?: boolean }) => (
  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}>
    <path d={d} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function Reader({
  learnerId,
  chapters,
  unlocked,
  subscribed,
  startPage,
}: {
  learnerId: string;
  chapters: Chapter[];
  unlocked: number;
  subscribed: boolean;
  startPage: number;
}) {
  const t = useTranslations('book');
  const router = useRouter();
  const open = chapters.filter((c) => isOpen(c, unlocked));
  // Chapters open in order, so the readable pages run from the front cover without gaps.
  const lastOpen = Math.max(...open.map((c) => pageRange(c)[1]));

  const [page, setPage] = useState(Math.min(Math.max(1, startPage), lastOpen));
  const [pastEnd, setPastEnd] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [mode, setMode] = useState<'swipe' | 'scroll'>('swipe');
  const [zoom, setZoom] = useState(false);
  const [paper, setPaper] = useState<Paper>('warm');
  const [choosing, setChoosing] = useState(false);
  const [noticeClosed, setNoticeClosed] = useState(false);
  const [marker, setMarker] = useState<Colour | null>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [erasing, setErasing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [listOpen, setListOpen] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<'background' | 'highlights' | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout>>();
  const chapter = chapterOfPage(chapters, page)!;
  const [first, last] = pageRange(chapter);

  // A refused page means access changed since this screen opened, so start again from the list.
  const refused = useCallback(() => router.replace('/learn?tab=book'), [router]);

  useEffect(() => {
    if (window.localStorage.getItem(MODE_KEY) === 'scroll') setMode('scroll');
    const saved = window.localStorage.getItem(PAPER_KEY);
    if (saved && saved in PAPERS) setPaper(saved as Paper);
    supabase
      .from('highlights')
      .select('id, page, range, color')
      .eq('learner_id', learnerId)
      .then(({ data }) => data && setHighlights(data as Highlight[]));
    supabase
      .from('bookmarks')
      .select('page')
      .eq('learner_id', learnerId)
      .then(({ data }) => data && setBookmarks(data.map((b) => b.page).sort((a, b) => a - b)));
  }, [learnerId]);

  useEffect(() => {
    window.history.replaceState(null, '', `/learn/book?page=${page}`);
    // Reaching the last page finishes the chapter. That is kept even if they page back later.
    const finished = page === last;
    const timer = setTimeout(
      () => {
        const now = new Date().toISOString();
        supabase
          .from('reading_progress')
          .upsert({
            learner_id: learnerId,
            chapter_id: chapter.id,
            last_page: page,
            updated_at: now,
            ...(finished && { completed_at: now }),
          })
          .then(({ error }) => error && console.warn('[book] progress not saved', error.message));
      },
      finished ? 0 : 600
    );
    return () => clearTimeout(timer);
  }, [learnerId, chapter.id, page, last]);

  // Fetch the next page while this one is being read.
  useEffect(() => {
    if (page >= lastOpen) return;
    const timer = setTimeout(() => loadPage(page + 1).catch(() => {}), 400);
    return () => clearTimeout(timer);
  }, [page, lastOpen]);

  const go = useCallback(
    (next: number) => {
      setListOpen(false);
      setPicked([]);
      if (next > lastOpen) {
        // Turning past the free pages offers Learner Plus; subscribers are told more is coming.
        if (!subscribed) setUpgrading(true);
        else setPastEnd(lastOpen < LAST_PAGE);
        return;
      }
      setPastEnd(false);
      setPage(Math.max(1, next));
      area.current?.scrollTo({ top: 0 });
    },
    [lastOpen, subscribed]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && ['p', 's', 'c'].includes(e.key.toLowerCase())) return e.preventDefault();
      if (e.key === 'ArrowRight') go(page + 1);
      if (e.key === 'ArrowLeft') go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, page]);

  // Scrolling: the page crossing the middle of the screen is the one being read.
  useEffect(() => {
    if (mode !== 'scroll' || !scroller.current) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setPage(Number((entry.target as HTMLElement).dataset.page));
        }
      },
      { root: area.current, rootMargin: '-50% 0px -50% 0px' }
    );
    scroller.current.querySelectorAll('[data-page]').forEach((el) => watcher.observe(el));
    return () => watcher.disconnect();
  }, [mode, chapter.id]);

  // When scrolling starts, or moves to another chapter, bring the current page into view.
  useEffect(() => {
    if (mode !== 'scroll') return;
    scroller.current?.querySelector(`[data-page="${page}"]`)?.scrollIntoView({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, chapter.id]);

  function changeMode() {
    const next = mode === 'swipe' ? 'scroll' : 'swipe';
    setMode(next);
    window.localStorage.setItem(MODE_KEY, next);
  }

  // One stroke per press of a colour: the highlighter is put down as the finger lifts.
  async function addHighlight(on: number, range: Rect[]) {
    const color = marker;
    setMarker(null);
    setPicked([]);
    const { data, error } = await supabase
      .from('highlights')
      .insert({ learner_id: learnerId, chapter_id: chapterOfPage(chapters, on)!.id, page: on, range, color })
      .select('id, page, range, color')
      .single();
    setSaveFailed(!!error);
    if (data) setHighlights((all) => [...all, data as Highlight]);
  }

  async function removeHighlights(ids: string[]) {
    const { error } = await supabase.from('highlights').delete().in('id', ids);
    setSaveFailed(!!error);
    if (error) return;
    setHighlights((all) => all.filter((h) => !ids.includes(h.id)));
    setPicked([]);
  }

  // Like the highlighter, the eraser is put down after one go.
  function erase(ids: string[]) {
    setErasing(false);
    removeHighlights(ids);
  }

  const marked = bookmarks.includes(page);
  async function toggleBookmark() {
    const { error } = marked
      ? await supabase.from('bookmarks').delete().eq('learner_id', learnerId).eq('page', page)
      : await supabase.from('bookmarks').insert({ learner_id: learnerId, chapter_id: chapter.id, page });
    setSaveFailed(!!error);
    if (!error) {
      setBookmarks((all) => (marked ? all.filter((p) => p !== page) : [...all, page].sort((a, b) => a - b)));
    }
  }

  function choosePaper(next: Paper) {
    window.localStorage.setItem(PAPER_KEY, next);
    setPaper(next);
    setChoosing(false);
  }

  // The iPhone paints the strip behind the clock from the page colour, so match it to the paper.
  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const colour = dark && paper !== 'night' ? '#0A0A0B' : PAPERS[paper].screen;
    const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
    const before = metas.map((m) => m.content);
    metas.forEach((m) => (m.content = colour));
    document.body.style.backgroundColor = colour;
    return () => {
      metas.forEach((m, i) => (m.content = before[i]));
      document.body.style.backgroundColor = '';
    };
  }, [paper]);

  // A name over the colours: on hover with a mouse, and for a moment after a tap on a phone.
  function tipProps(name: 'background' | 'highlights') {
    const show = () => {
      clearTimeout(tipTimer.current);
      setTip(name);
    };
    return {
      onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && show(),
      onPointerLeave: (e: React.PointerEvent) => e.pointerType === 'mouse' && setTip(null),
      onFocus: show,
      onBlur: () => setTip(null),
      onClick: () => {
        show();
        tipTimer.current = setTimeout(() => setTip(null), 1500);
      },
    };
  }

  const tipFor = (name: 'background' | 'highlights') =>
    tip === name && (
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-text-primary px-3 py-1 font-body text-[11.5px] text-bg shadow-[var(--shadow-card)]">
        {name === 'background' ? t('backgroundTip') : t('highlightsTip')}
      </span>
    );

  const pageProps = (n: number) => ({
    page: n,
    paper,
    highlights: highlights.filter((h) => h.page === n),
    marker,
    erasing,
    onErase: erase,
    onHighlight: addHighlight,
    picked,
    onPick: setPicked,
    onRefused: refused,
    label: t('pageOf', { page: n, total: LAST_PAGE }),
    errorText: t('loadError'),
    retryText: t('retry'),
  });

  const tool = 'flex h-10 min-w-8 items-center justify-center rounded-full px-1 text-text-primary min-[360px]:min-w-9 min-[360px]:px-2';
  const pages = mode === 'swipe' ? [page] : Array.from({ length: last - first + 1 }, (_, i) => first + i);

  return (
    <main
      className={`book-reader fixed inset-0 flex select-none flex-col dark:bg-bg ${
        paper === 'night' ? 'book-night' : paper === 'white' ? 'bg-white' : 'bg-[#FBF7EE]'
      }`}
      style={{ WebkitTouchCallout: 'none' }}
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <header className="mx-auto w-full max-w-[720px] shrink-0 px-3 pt-[calc(10px+env(safe-area-inset-top))]">
        <div className="flex items-center gap-1">
          <Link href="/learn?tab=book" aria-label={t('back')} className={tool}>
            <span className="rtl:rotate-180">
              <Icon d="M15 5l-7 7 7 7" />
            </span>
          </Link>
          <p dir="ltr" className="min-w-0 flex-1 truncate font-heading text-[14px] font-bold text-text-primary">
            {chapter.order}. {chapter.title}
          </p>
          <button type="button" className={tool} aria-label={zoom ? t('zoomOut') : t('zoomIn')} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            <Icon d={zoom ? 'M11 4a7 7 0 100 14 7 7 0 000-14zM8 11h6M20 20l-4-4' : 'M11 4a7 7 0 100 14 7 7 0 000-14zM8 11h6M11 8v6M20 20l-4-4'} />
          </button>
          <button type="button" className={`${tool} font-heading text-[12px] font-bold`} onClick={changeMode}>
            {mode === 'swipe' ? t('scrollMode') : t('swipeMode')}
          </button>
        </div>
        {!noticeClosed && (
          <div className="mt-1 flex items-start gap-1">
            <p className="flex-1 px-2 font-body text-[11.5px] leading-snug text-text-muted">{t('personalised')}</p>
            {/* Closed for this visit only; it is back the next time the book is opened. */}
            <button type="button" aria-label={t('closeNotice')} className="shrink-0 p-2 text-text-muted" onClick={() => setNoticeClosed(true)}>
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
      </header>

      <div ref={area} data-scroller className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
      <div
        className="mx-auto w-full overflow-x-auto px-3"
        style={{ maxWidth: zoom ? 1100 : 'min(720px, max(360px, calc((100dvh - 230px) * 0.647)))' }}
      >
        <div
          ref={scroller}
          dir="ltr"
          className="flex flex-col gap-3"
          style={{ width: zoom ? '175%' : '100%', touchAction: marker || erasing ? 'none' : mode === 'swipe' && !zoom ? 'pan-y pinch-zoom' : undefined }}
          onPointerDown={(e) => {
            // A second finger means pinching, not turning the page.
            swipe.current = e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
          }}
          onPointerUp={(e) => {
            const start = swipe.current;
            swipe.current = null;
            if (!start || start.id !== e.pointerId || mode !== 'swipe' || zoom || marker || erasing) return;
            if ((window.visualViewport?.scale ?? 1) > 1.05) return;
            const dx = e.clientX - start.x;
            if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.4) go(page + (dx < 0 ? 1 : -1));
          }}
        >
          {pages.map((n) => (
            <BookPage key={n} {...pageProps(n)} />
          ))}
        </div>
      </div>

      {mode === 'scroll' && last < lastOpen && !pastEnd && (
        <button type="button" className="mx-auto mt-4 block font-heading text-[13px] font-bold text-orange-text" onClick={() => go(last + 1)}>
          {t('nextChapter')}
        </button>
      )}

      {pastEnd && (
        <div role="status" className="neu-raised mx-auto mt-4 max-w-[420px] rounded-neu-md px-5 py-5 text-center">
          <p className="font-heading text-[14px] font-bold text-text-primary">{t('monthly')}</p>
          <Link href="/learn?tab=book" className="mt-2 inline-block font-body text-[13px] text-orange-text underline">
            {t('back')}
          </Link>
        </div>
      )}
      </div>

      {upgrading && <UpgradeDialog onClose={() => setUpgrading(false)} />}

      <nav className="relative z-20 shrink-0 bg-card pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-nav)]">
        {/* The offer stays in view on the last free page. */}
        {!subscribed && lastOpen < LAST_PAGE && page === lastOpen && (
          <div className="mx-auto max-w-[420px] px-4 pt-3 text-center">
            <p className="font-heading text-[14px] font-bold text-text-primary">{t('finishedFreeTitle')}</p>
            <p className="mt-1 font-body text-[12px] leading-snug text-text-muted">{t('finishedFreeBody')}</p>
            <Link href={PLAN_HREF} className="neu-raised-accent mt-2 block rounded-full py-3 font-heading text-[14px] font-bold text-black">
              {t('upgradeCta')}
            </Link>
          </div>
        )}
        {marker && <p className="px-4 pt-2 text-center font-body text-[11.5px] text-text-muted">{t('highlightHint')}</p>}
        {erasing && <p className="px-4 pt-2 text-center font-body text-[11.5px] text-text-muted">{t('eraseHint')}</p>}
        {picked.length > 0 && (
          <div className="flex justify-center px-4 pt-3">
            <button type="button" className="nm-raised rounded-full px-5 py-2.5 font-heading text-[13px] font-bold text-text-primary" onClick={() => removeHighlights(picked)}>
              {t('removeHighlight')}
            </button>
          </div>
        )}
        {saveFailed && <p role="alert" className="px-4 pt-2 text-center font-body text-[12px] text-orange-text">{t('saveError')}</p>}
        {listOpen && (
          <div className="mx-auto flex max-h-[30dvh] max-w-[720px] flex-wrap justify-center gap-2 overflow-y-auto px-4 pt-3">
            {bookmarks.filter((p) => p <= lastOpen).length === 0 && (
              <p className="font-body text-[12.5px] text-text-muted">{t('noBookmarks')}</p>
            )}
            {bookmarks
              .filter((p) => p <= lastOpen)
              .map((p) => (
                <button key={p} type="button" className="nm-raised rounded-full px-3 py-2 font-body text-[12px] text-text-primary" onClick={() => go(p)}>
                  {t('pageOf', { page: p, total: LAST_PAGE })}
                </button>
              ))}
          </div>
        )}
        <div dir="ltr" className="mx-auto flex h-[64px] max-w-[720px] items-center justify-between px-1">
          <button type="button" className={`${tool} disabled:opacity-30`} aria-label={t('previous')} disabled={page === 1} onClick={() => go(page - 1)}>
            <Icon d="M15 5l-7 7 7 7" />
          </button>
          <div className="flex items-center">
            <div className="relative" {...tipProps('background')}>
              {!choosing && tipFor('background')}
              {choosing && (
                <div className="absolute bottom-full left-1/2 mb-2 flex -translate-x-1/3 gap-1 rounded-full bg-card p-1.5 shadow-[var(--shadow-card)]">
                  {(Object.keys(PAPERS) as Paper[]).map((id) => (
                    <button key={id} type="button" className={tool} aria-label={t(PAPERS[id].label)} aria-pressed={paper === id} onClick={() => choosePaper(id)}>
                      <span
                        aria-hidden
                        className={`h-6 w-6 rounded-full border border-text-muted ${paper === id ? 'ring-2 ring-offset-2 ring-offset-card ring-text-primary' : ''}`}
                        style={{ background: PAPERS[id].swatch }}
                      />
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className={tool} aria-label={t('backgroundTip')} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                <span aria-hidden className="h-6 w-6 rounded-full border border-text-muted" style={{ background: PAPERS[paper].swatch }} />
              </button>
            </div>
            <span aria-hidden className="mx-1 h-6 w-px bg-line" />
            <div className="relative flex items-center" {...tipProps('highlights')}>
              {!marker && !erasing && tipFor('highlights')}
              {(['yellow', 'orange'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={tool}
                  aria-label={`${t('highlight')}: ${t(c)}`}
                  aria-pressed={marker === c}
                  onClick={() => {
                    setPicked([]);
                    setErasing(false);
                    setMarker(marker === c ? null : c);
                  }}
                >
                  <span
                    className={`h-6 w-6 rounded-full ${marker === c ? 'ring-2 ring-offset-2 ring-offset-card ring-text-primary' : ''}`}
                    style={{ background: c === 'yellow' ? '#FFE45C' : '#F9903F' }}
                  />
                </button>
              ))}
              <button
                type="button"
                className={tool}
                aria-label={t('eraser')}
                aria-pressed={erasing}
                onClick={() => {
                  setPicked([]);
                  setMarker(null);
                  setErasing(!erasing);
                }}
              >
                <span className={`flex h-7 w-7 items-center justify-center rounded-full ${erasing ? 'ring-2 ring-text-primary' : ''}`}>
                  <Icon d="M8.5 19.5l-4.2-4.2a1.5 1.5 0 010-2.1l8.9-8.9a1.5 1.5 0 012.1 0l4.4 4.4a1.5 1.5 0 010 2.1l-8.7 8.7zM9 9l6.5 6.5M11 19.5h9" />
                </span>
              </button>
            </div>
          </div>
          <span className="whitespace-nowrap font-body text-[11px] tabular-nums text-text-muted min-[360px]:text-[12px]">
            {page} / {LAST_PAGE}
          </span>
          <div className="flex items-center">
            <button type="button" className={`${tool} ${marked ? 'text-orange' : ''}`} aria-label={marked ? t('removeBookmark') : t('bookmark')} aria-pressed={marked} onClick={toggleBookmark}>
              <Icon d="M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z" filled={marked} />
            </button>
            <button type="button" className={tool} aria-label={t('bookmarks')} aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
              <Icon d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
            </button>
          </div>
          <button type="button" className={`${tool} disabled:opacity-30`} aria-label={t('next')} disabled={page === LAST_PAGE} onClick={() => go(page + 1)}>
            <Icon d="M9 5l7 7-7 7" />
          </button>
        </div>
      </nav>
    </main>
  );
}
