import { describe, expect, it } from 'vitest';
import { chapterOfPage, isOpen } from '@/lib/book/chapters';
import { snapToLines, type Rect } from '@/lib/book/highlight';
import { toNight } from '@/lib/book/night';
import { monthsSince, unlockedChapters } from '@/lib/book/release';

const at = (iso: string) => new Date(`${iso}T10:00:00+02:00`);
const active = { status: 'active' as const, started_at: '2027-01-15T10:00:00+02:00', next_billing_date: null };

describe('staggered release', () => {
  it('gives non-subscribers Chapter 1 only', () => {
    expect(unlockedChapters(null)).toBe(1);
  });

  it('opens three more chapters per paid month, all by the sixth payment', () => {
    const on = (date: string) => unlockedChapters(active, at(date));
    expect(on('2027-01-15')).toBe(4);
    expect(on('2027-02-14')).toBe(4);
    expect(on('2027-02-15')).toBe(7);
    expect(on('2027-05-15')).toBe(16);
    expect(on('2027-06-15')).toBe(18);
    expect(on('2028-01-15')).toBe(18);
  });

  it('keeps a cancelled learner in until the paid month ends', () => {
    const cancelled = { ...active, status: 'cancelled' as const, next_billing_date: '2027-02-15' };
    expect(unlockedChapters(cancelled, at('2027-02-14'))).toBe(4);
    expect(unlockedChapters(cancelled, at('2027-02-15'))).toBe(1);
  });

  it('locks a failed payment', () => {
    expect(unlockedChapters({ ...active, status: 'past_due' }, at('2027-03-01'))).toBe(1);
  });

  it('counts a month end as a full month', () => {
    expect(monthsSince(at('2027-01-31'), at('2027-02-27'))).toBe(0);
    expect(monthsSince(at('2027-01-31'), at('2027-02-28'))).toBe(1);
  });
});

describe('chapters and pages', () => {
  const chapters = [
    { content_ref: '1-14', order: 1, is_free: true },
    { content_ref: '15-17', order: 2, is_free: false },
  ];
  it('puts the cover in the free chapter', () => {
    expect(chapterOfPage(chapters, 1)).toBe(chapters[0]);
    expect(chapterOfPage(chapters, 15)).toBe(chapters[1]);
    expect(chapterOfPage(chapters, 18)).toBeNull();
    expect(chapterOfPage(chapters, NaN)).toBeNull();
    expect(isOpen(chapters[0], 1)).toBe(true);
    expect(isOpen(chapters[1], 1)).toBe(false);
  });
});

describe('highlighter', () => {
  const lines: Rect[] = [
    [0.1, 0.1, 0.8, 0.03],
    [0.1, 0.14, 0.8, 0.03],
  ];
  it('stays within the dragged words on one line', () => {
    const [bar] = snapToLines(lines, [0.3, 0.11], [0.5, 0.12]);
    expect(bar[0]).toBeCloseTo(0.3);
    expect(bar[2]).toBeCloseTo(0.2);
  });
  it('runs to the end of the first line and the start of the next', () => {
    const [first, second] = snapToLines(lines, [0.5, 0.11], [0.4, 0.15]);
    expect(first[0]).toBeCloseTo(0.5);
    expect(first[2]).toBeCloseTo(0.4);
    expect(second[0]).toBeCloseTo(0.1);
    expect(second[2]).toBeCloseTo(0.3);
  });
  it('marks nothing on blank paper', () => {
    expect(snapToLines(lines, [0.2, 0.5], [0.6, 0.6])).toEqual([]);
  });
});

describe('night page', () => {
  const night = (r: number, g: number, b: number) => {
    const pixel = new Uint8ClampedArray([r, g, b, 255]);
    toNight(pixel);
    return Array.from(pixel);
  };
  it('swaps paper and ink but keeps the orange orange', () => {
    expect(night(255, 255, 255)).toEqual([18, 18, 18, 255]);
    expect(night(0, 0, 0)).toEqual([214, 214, 214, 255]);
    const [r, g, b] = night(243, 112, 33);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
  });
});
