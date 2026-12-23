export const CITY_MAX = 60;

/** Tidies what was typed. Returns null when there is nothing to save. */
export function cleanCity(input: string): string | null {
  const city = Array.from(input.replace(/\s+/g, ' ').trim()).slice(0, CITY_MAX).join('').trim();
  return city || null;
}
