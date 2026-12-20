// Dev-only: screenshots of Home, Calendar and Learn on the new page background. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783992${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  await login(page, base, acct);
  for (const [name, path] of [['home', '/dashboard'], ['calendar', '/calendar'], ['learn', '/learn']]) {
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
    console.log(name, 'bg', await page.evaluate(() => getComputedStyle(document.querySelector('main')).backgroundColor));
    await page.screenshot({ path: `${out}/white-${name}.png` });
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
