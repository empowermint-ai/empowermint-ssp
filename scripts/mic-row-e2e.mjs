// Dev-only: mic sits on the photo row, bottom right. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783997${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  await ctx.addInitScript(() => { window.webkitSpeechRecognition = window.SpeechRecognition = function () { this.start = () => {}; this.stop = () => {}; }; });
  const page = await ctx.newPage();
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Add/ }).first().click();
  await page.waitForTimeout(600);
  const mic = page.getByRole('button', { name: /speak/i });
  const photo = page.getByRole('button', { name: /photo/i });
  const m = await mic.boundingBox(), p = await photo.boundingBox();
  check(m && p && Math.abs((m.y + m.height / 2) - (p.y + p.height / 2)) < 6, 'mic is level with the photo line');
  check(m && m.x > 300, `mic is at the right (x=${m && Math.round(m.x)})`);
  await page.screenshot({ path: `${out}/mic-row.png` });
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
