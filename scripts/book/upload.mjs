// Puts the rendered pages into the private book-pages bucket.
// Usage: node --env-file=.env.local scripts/book/upload.mjs <folder from render.swift>
import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const folder = process.argv[2];
const store = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
}).storage.from('book-pages');

const PAGES = 106;
for (let page = 1; page <= PAGES; page++) {
  const name = String(page).padStart(3, '0');
  const jpg = await sharp(`${folder}/${name}.png`).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer();
  const files = [
    [`${name}.jpg`, jpg, 'image/jpeg'],
    [`${name}.json`, await readFile(`${folder}/${name}.json`), 'application/json'],
  ];
  for (const [file, body, contentType] of files) {
    const { error } = await store.upload(file, body, { contentType, upsert: true });
    if (error) throw new Error(`${file}: ${error.message}`);
  }
}
console.log(`uploaded ${PAGES} pages`);
