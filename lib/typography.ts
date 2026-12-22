/**
 * Keeps the last two words of a short line together (joined with a no-break space), so a
 * greeting can never leave just the name ("Ebie!") alone on a second line. This is the
 * fallback for older browsers that ignore `text-wrap: balance`; modern ones balance the
 * whole line on top of it. Only done when the pair is short (14 characters fits the narrowest phone), so a long name can still
 * wrap instead of overflowing.
 */
export function keepTailTogether(text: string, maxTail = 14): string {
  const match = /^(.*\S)\s+(\S+)$/.exec(text.trim());
  if (!match) return text;
  const words = match[1].split(/\s+/);
  const prev = words[words.length - 1];
  if (prev.length + 1 + match[2].length > maxTail) return text;
  return `${match[1]}\u00A0${match[2]}`;
}
