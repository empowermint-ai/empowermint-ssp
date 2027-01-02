'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { snapToLines, contains, overlaps, type Rect } from '@/lib/book/highlight';
import { FIRST_PAGE, LAST_PAGE } from '@/lib/book/chapters';
import { DIM_ONLY, NIGHT_PAGE, toNight } from '@/lib/book/night';

export type Colour = 'yellow' | 'orange';
export type Paper = 'warm' | 'white' | 'night';
export interface Highlight {
  id: string;
  page: number;
  range: Rect[];
  color: Colour;
}

const INK: Record<Colour, string> = { yellow: '#FFE45C', orange: '#FFB067' };
/** The page as it will be shown on the chosen paper, drawn once and reused while highlighting. */
function prepare(image: ImageBitmap, page: number, paper: Paper, dark: boolean): HTMLCanvasElement {
  const base = document.createElement('canvas');
  base.width = image.width;
  base.height = image.height;
  const ctx = base.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  if (paper === 'night') {
    if (DIM_ONLY.includes(page)) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = '#8A8A8A';
      ctx.fillRect(0, 0, base.width, base.height);
    } else {
      const data = ctx.getImageData(0, 0, base.width, base.height);
      toNight(data.data);
      ctx.putImageData(data, 0, 0);
    }
  } else if (paper === 'warm' && page !== FIRST_PAGE && page !== LAST_PAGE) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = dark ? PAPER.dark : PAPER.light;
    ctx.fillRect(0, 0, base.width, base.height);
  }
  return base;
}

/** The paper is warmed to spare the eyes. The two covers are left exactly as printed. */
const PAPER = { light: '#FAF4E6', dark: '#DDD3BF' };
const RATIO = 612 / 396;

const ahead = new Map<number, { at: number; page: Promise<Loaded> }>();

interface Loaded {
  status: number;
  blob?: Blob;
  lines: Rect[];
}

/** Fetches a page, or hands over the one fetched a moment ago, so that turning feels immediate. */
export function loadPage(page: number): Promise<Loaded> {
  const held = ahead.get(page);
  if (held && Date.now() - held.at < 60_000) return held.page;
  const request = (async () => {
    const response = await fetch(`/api/book/page/${page}`, { headers: { 'x-book-reader': '1' }, cache: 'no-store' });
    if (!response.ok) {
      ahead.delete(page);
      return { status: response.status, lines: [] };
    }
    return {
      status: response.status,
      blob: await response.blob(),
      lines: JSON.parse(response.headers.get('x-page-lines') ?? '[]') as Rect[],
    };
  })();
  request.catch(() => ahead.delete(page));
  ahead.set(page, { at: Date.now(), page: request });
  // A few pages either side is plenty.
  if (ahead.size > 6) ahead.delete(ahead.keys().next().value as number);
  return request;
}

export default function BookPage({
  page,
  paper,
  highlights,
  marker,
  erasing,
  onErase,
  onHighlight,
  picked,
  onPick,
  onRefused,
  label,
  errorText,
  retryText,
}: {
  page: number;
  paper: Paper;
  highlights: Highlight[];
  /** Set while the learner is highlighting. */
  marker: Colour | null;
  /** Set while the learner is using the eraser. */
  erasing: boolean;
  onErase: (ids: string[]) => void;
  onHighlight: (page: number, rects: Rect[]) => void;
  /** Highlights the learner has tapped, outlined until removed or dismissed. */
  picked: string[];
  /** A tap on the page: the highlights under the finger, if any. */
  onPick: (ids: string[]) => void;
  onRefused: () => void;
  label: string;
  errorText: string;
  retryText: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<ImageBitmap | null>(null);
  const lines = useRef<Rect[]>([]);
  const drawn = useRef<{ key: string; image: ImageBitmap; base: HTMLCanvasElement } | null>(null);
  const from = useRef<[number, number] | null>(null);
  const pressed = useRef<[number, number] | null>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Rect[]>([]);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // Only fetch a page once it is nearly on screen (matters when scrolling a whole chapter).
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      // The reader's own scrolling area, so that pages just below the screen are fetched early.
      root: box.current?.closest('[data-scroller]'),
      rootMargin: '800px',
    });
    if (box.current) watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let stale = false;
    setState('loading');
    (async () => {
      const loaded = await loadPage(page);
      if (loaded.status === 401 || loaded.status === 403) return onRefused();
      if (!loaded.blob) throw new Error(String(loaded.status));
      const bitmap = await createImageBitmap(loaded.blob);
      if (stale) return;
      picture.current = bitmap;
      lines.current = loaded.lines;
      setState('ready');
    })().catch(() => !stale && setState('failed'));
    return () => {
      stale = true;
    };
  }, [near, page, attempt, onRefused]);

  useEffect(() => {
    const el = canvas.current;
    const image = picture.current;
    const ctx = el?.getContext('2d');
    if (state !== 'ready' || !el || !image || !ctx) return;
    const key = `${page}-${paper}-${dark}`;
    if (drawn.current?.key !== key || drawn.current.image !== image) {
      drawn.current = { key, image, base: prepare(image, page, paper, dark) };
    }
    el.width = image.width;
    el.height = image.height;
    ctx.drawImage(drawn.current.base, 0, 0);
    // At night the marker is a see-through wash; on paper it darkens like real ink.
    ctx.globalCompositeOperation = paper === 'night' ? 'source-over' : 'multiply';
    const paint = (rects: Rect[], colour: Colour) => {
      ctx.globalAlpha = paper === 'night' ? 0.36 : 1;
      ctx.fillStyle = INK[colour];
      for (const [x, y, w, h] of rects) ctx.fillRect(x * el.width, y * el.height, w * el.width, h * el.height);
      ctx.globalAlpha = 1;
    };
    highlights.forEach((h) => paint(h.range, h.color));
    if (marker) paint(draft, marker);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = paper === 'night' ? '#FFFFFF' : '#1A1A1A';
    ctx.lineWidth = 4;
    for (const h of highlights.filter((h) => picked.includes(h.id))) {
      for (const [x, y, w, hh] of h.range) ctx.strokeRect(x * el.width, y * el.height, w * el.width, hh * el.height);
    }
  }, [state, page, paper, dark, highlights, draft, marker, picked]);

  const point = useCallback((event: React.PointerEvent): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
  }, []);

  return (
    <div
      ref={box}
      data-page={page}
      className="relative w-full overflow-hidden rounded-[6px] shadow-[var(--shadow-card)]"
      style={{ aspectRatio: `1 / ${RATIO}`, background: paper === 'night' ? NIGHT_PAGE : paper === 'white' ? '#FFFFFF' : dark ? PAPER.dark : PAPER.light }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: marker || erasing ? 'none' : undefined, cursor: marker ? 'text' : erasing ? 'pointer' : undefined }}
        onPointerDown={(e) => {
          pressed.current = [e.clientX, e.clientY];
          if (!marker && !erasing) return;
          from.current = point(e);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => marker && from.current && setDraft(snapToLines(lines.current, from.current, point(e)))}
        onPointerUp={(e) => {
          const down = pressed.current;
          const start = from.current;
          pressed.current = null;
          from.current = null;
          setDraft([]);
          if (!down) return;
          const end = point(e);
          // Barely moved: a tap, not a stroke or a page turn.
          const tapped = Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8;
          if (erasing) {
            // A tap rubs out what is under the finger; a drag rubs out everything it passes over.
            const swept = !tapped && start ? snapToLines(lines.current, start, end) : [];
            const ids = highlights.filter((h) => contains(h.range, end) || overlaps(h.range, swept)).map((h) => h.id);
            if (ids.length) onErase(ids);
            return;
          }
          if (tapped) {
            onPick(highlights.filter((h) => contains(h.range, end)).map((h) => h.id));
            return;
          }
          if (!start) return;
          const rects = snapToLines(lines.current, start, end);
          if (rects.length) onHighlight(page, rects);
        }}
        onPointerCancel={() => {
          pressed.current = null;
          from.current = null;
          setDraft([]);
        }}
      />
      {state === 'loading' && <div className="absolute inset-0 animate-pulse bg-black/5" />}
      {state === 'failed' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
          <p className="font-body text-[13px] text-black">{errorText}</p>
          <button
            type="button"
            className="font-heading text-[13px] font-bold text-black underline"
            onClick={() => setAttempt((n) => n + 1)}
          >
            {retryText}
          </button>
        </div>
      )}
    </div>
  );
}
