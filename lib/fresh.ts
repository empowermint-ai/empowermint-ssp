/**
 * Data the server sends with a page is current only for the first screen of a visit. Moving between
 * screens inside the app can bring back a copy of a page the browser kept earlier, and the learner
 * may have changed things since. So: each kind of data is trusted from the server only the first
 * time it appears in a visit (and only if the page was rendered moments ago); after that the
 * screen asks the database again, exactly as it always did.
 */
const used = new Set<string>();

/** True when a screen's server-rendered data was produced moments ago. */
export function isFresh(renderedAt: number | undefined, windowMs = 15_000): boolean {
  return typeof renderedAt === 'number' && Math.abs(Date.now() - renderedAt) < windowMs;
}

/** Safe to read while rendering: has this kind of data already been shown in this visit? */
export function initialAllowed(key: string): boolean {
  return !used.has(key);
}

/** Call from an effect once the first screen of this data has been shown. */
export function markInitialUsed(key: string) {
  used.add(key);
}
