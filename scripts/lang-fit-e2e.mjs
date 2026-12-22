// Dev-only: do the new screens fit in every language? Throwaway account, always deleted.
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
try {
  for (const l of ['af', 'zu', 'xh', 'fr', 'ar', 'ha', 'hi', 'pt', 'sw', 'th']) {
    const ctx = await newContext(browser, { base, scheme: 'light', lang: l });
    const page = await ctx.newPage();
    await login(page, base, acct);
    await ctx.addCookies([{ name: 'NEXT_LOCALE', value: l, url: base }]); // set after login, which syncs the saved language
    await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
    const cut = await page.$$eval('[role=tab]', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    const lang = await page.evaluate(() => document.documentElement.lang);
    console.log(l, 'html lang=' + lang, cut.length ? 'TRUNCATED: ' + cut.join(' | ') : 'tabs fit');
    if (l === 'zu' || l === 'ar') await page.screenshot({ path: `${out}/lang-${l}.png` });
    const home = await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' }).then(() => page.$$eval('h2, h1, button', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.textContent.slice(0, 30))));
    if (home.length) console.log('  dashboard clipped:', home.join(' | '));
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
