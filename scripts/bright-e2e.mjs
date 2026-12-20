// Dev-only: greeting size + background on Home, throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    const page = await ctx.newPage();
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({
      greeting: getComputedStyle(document.querySelector('h1')).fontSize,
      todo: getComputedStyle([...document.querySelectorAll('*')].filter((e) => e.children.length === 0).find((e) => e.textContent.trim() === 'Your To Do List')).fontSize,
      plan: getComputedStyle([...document.querySelectorAll('*')].filter((e) => e.children.length === 0).find((e) => e.textContent.trim() === 'Your Study Plan')).fontSize,
      bg: getComputedStyle(document.body).backgroundColor,
    }));
    console.log(scheme, JSON.stringify(r));
    await page.screenshot({ path: `${out}/bright-${scheme}.png` });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
