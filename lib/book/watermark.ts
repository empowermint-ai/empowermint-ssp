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
  const size = width / 38;
  const face = loadFont();
  const line = face.getPath(text, 0, 0, size).toPathData(1);
  const step = face.getAdvanceWidth(text, size) + size * 3;

  let marks = '';
  for (let row = 0, y = -height * 0.3; y < height * 1.3; row++, y += height / 7) {
    for (let x = -width * 0.5 + (row % 2) * (step / 2); x < width * 1.5; x += step) {
      marks += `<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)})" d="${line}"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <g fill="#5a5a5a" fill-opacity="0.13" transform="rotate(-28 ${width / 2} ${height / 2})">${marks}</g></svg>`;

  return sharp(image)
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 86 })
    .toBuffer();
}
