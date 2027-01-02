import 'server-only';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse, type Font } from 'opentype.js';
import sharp from 'sharp';

// The learner's name, number and the time, burnt into the picture on the server so there is no
// clean copy to be had from the browser. Letters are drawn as shapes, so no system font is needed.

let font: Font | null = null;
function loadFont(): Font {
  if (!font) {
    const file = readFileSync(path.join(process.cwd(), 'assets/fonts/watermark.ttf'));
    font = parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  }
  return font;
}

export async function watermark(image: Buffer, text: string): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(image).metadata();
  const face = loadFont();
  // Smaller for a long name, so that the whole line stays on the page.
  const size = Math.min(width / 38, (width * 0.8) / face.getAdvanceWidth(text, 1));
  const line = face.getPath(text, -face.getAdvanceWidth(text, size) / 2, 0, size).toPathData(1);

  // Three times a page: any crop of useful size still carries one, without crowding the words.
  const marks = [
    [0.42, 0.22],
    [0.58, 0.52],
    [0.42, 0.82],
  ]
    .map(([x, y]) => `<path transform="translate(${(x * width).toFixed(0)} ${(y * height).toFixed(0)}) rotate(-28)" d="${line}"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <g fill="#5a5a5a" fill-opacity="0.13">${marks}</g></svg>`;

  return sharp(image)
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 86 })
    .toBuffer();
}
