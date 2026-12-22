import { describe, expect, it } from 'vitest';
import { isThaiTag, segmentWords, wrapOnWordBoundaries } from '@/lib/i18n/thaiBreaks';

const HEADLINE = 'Ebie ใช้แพลนเนอร์การเรียนอัจฉริยะเพื่อให้การเรียนเป็นไปตามแผน ลองใช้ดูสิ';
// one unit per character: enough to exercise wrapping without a canvas
const measure = (s: string) => s.length;

describe('thaiBreaks', () => {
  it('recognises Thai tags only', () => {
    expect(isThaiTag('th')).toBe(true);
    expect(isThaiTag('th-TH-u-ca-gregory-nu-latn')).toBe(true);
    expect(isThaiTag('en-GB')).toBe(false);
    expect(isThaiTag('hi-IN')).toBe(false);
  });

  it('splits Thai into dictionary words, not characters', () => {
    const words = segmentWords('การเรียนเป็นไปตามแผน', 'th').filter((w) => w.trim());
    expect(words.length).toBeGreaterThan(1);
    expect(words.length).toBeLessThan(10);
    expect(words.join('')).toBe('การเรียนเป็นไปตามแผน');
  });

  it('wraps without losing text, adding spaces or ending a line mid-word', () => {
    const lines = wrapOnWordBoundaries(HEADLINE, 22, measure, 'th');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('').replace(/\s+/g, '')).toBe(HEADLINE.replace(/\s+/g, ''));
    // every line start and end sits on a word boundary reported by the segmenter
    const words = segmentWords(HEADLINE, 'th');
    let offset = 0;
    const boundaries = new Set<number>([0]);
    for (const w of words) {
      offset += w.length;
      boundaries.add(offset);
    }
    let pos = 0;
    for (const line of lines) {
      const start = HEADLINE.indexOf(line, pos);
      expect(boundaries.has(start)).toBe(true);
      expect(boundaries.has(start + line.length)).toBe(true);
      pos = start + line.length;
    }
  });

  it('keeps every line within the width unless a single word is wider', () => {
    const lines = wrapOnWordBoundaries(HEADLINE, 30, measure, 'th');
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(30);
  });
});

describe('Thai subject search', () => {
  it('finds a label that carries an invisible break hint when the whole word is typed', async () => {
    const { foldForSearch } = await import('@/lib/i18n/subjects');
    const label = 'วิทยาศาสตร์\u200bชีวภาพ';
    expect(foldForSearch(label).includes(foldForSearch('วิทยาศาสตร์ชีวภาพ'))).toBe(true);
    expect(foldForSearch(label).includes(foldForSearch('ชีวภาพ'))).toBe(true);
  });
});
