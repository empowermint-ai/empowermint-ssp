// Dev-only: today's session circle starts the timer; other days stay plain. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, base, acct);
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
  const starts = page.getByRole('button', { name: /^Start .* study session$/ });
  check((await starts.count()) === 3, `today: all 3 planned sessions have a Start circle (${await starts.count()})`);
  await page.screenshot({ path: `${out}/start-today.png` });
  // a session added for tomorrow is not startable
  const t = new Date(); t.setDate(t.getDate() + 1);
  await page.locator('button', { hasText: new RegExp(`^${t.getDate()}$`) }).first().click();
  await page.getByRole('button', { name: '+ Add a study session' }).click();
  await page.locator('button.bg-orange\\/10').first().click();
  await page.waitForTimeout(800);
  check((await starts.count()) === 0, 'tomorrow: the session shows, but has no Start circle');
  // back to today, tap one
  const today = new Date();
  await page.locator('button', { hasText: new RegExp(`^${today.getDate()}$`) }).first().click();
  await starts.first().click();
  await page.waitForURL(/\/timer\//, { timeout: 15000 });
  check(/\/timer\/[0-9a-f-]+/.test(page.url()), `tapping it opens the timer (${page.url().replace(base, '')})`);
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
