/**
 * Thai is written without spaces between words, so wrapping text by hand (canvas
 * and PDF drawing, where the browser's own line breaker is not available) cannot
 * split on spaces the way every other language here can. These helpers break at
 * real word boundaries using the platform's Thai dictionary (Intl.Segmenter), so a
 * line never ends in the middle of a word.
 *
 * Normal on-screen text does not need this: with <html lang="th"> every current
 * browser already breaks Thai lines at dictionary word boundaries.
 */

export function isThaiTag(tag: string | null | undefined): boolean {
  return !!tag && /^th(-|$)/i.test(tag);
}

type SegmenterCtor = new (
  locale: string,
  options: { granularity: 'word' }
) => { segment(input: string): Iterable<{ segment: string }> };

/** Words and the whitespace between them, in order. Falls back to space-splitting if Intl.Segmenter is missing. */
export function segmentWords(text: string, tag: string): string[] {
  const Segmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;
  if (!Segmenter) return text.split(/(\s+)/).filter(Boolean);
  return Array.from(new Segmenter(tag, { granularity: 'word' }).segment(text), (s) => s.segment);
}

/**
 * Greedy line wrap on word boundaries. `measure` returns the drawn width of a string,
 * so this works for any drawing surface (canvas context, jsPDF, ...).
 */
export function wrapOnWordBoundaries(
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
  tag: string
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const piece of segmentWords(text, tag)) {
    const candidate = line + piece;
    if (line.trim() && measure(candidate.trimEnd()) > maxWidth) {
      lines.push(line.trimEnd());
      line = piece.trimStart();
    } else {
      line = candidate;
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}
