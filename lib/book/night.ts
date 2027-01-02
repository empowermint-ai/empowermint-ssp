/** The night page and the ink on it. */
export const NIGHT_PAGE = '#121212';
const DARK = 0x12;
const LIGHT = 0xd6;

/** Photographs and the QR code would look like negatives, so these pages are only dimmed. */
export const DIM_ONLY = [1, 3, 82, 106];

/**
 * Turns a printed page into light writing on a dark page. Only lightness is flipped, so the
 * orange lines stay orange and the navy headings stay blue.
 */
export function toNight(pixels: Uint8ClampedArray): void {
  // A gentle curve lifts the faintest marks, so the watermark can still be seen at night.
  const shade = new Uint8Array(256);
  for (let v = 0; v < 256; v++) shade[v] = Math.round(DARK + Math.pow(v / 255, 0.85) * (LIGHT - DARK));
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const flip = 255 - Math.max(r, g, b) - Math.min(r, g, b);
    pixels[i] = shade[r + flip];
    pixels[i + 1] = shade[g + flip];
    pixels[i + 2] = shade[b + flip];
  }
}
