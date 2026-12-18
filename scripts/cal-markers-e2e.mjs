// Dev-only: day-panel markers are one size, throwaway account (always deleted).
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
    if (scheme === 'light') {
      await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Add a to-do' }).click();
      await page.getByPlaceholder('What do you need to do?').fill('Pack school bag today');
      await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
    }
    await page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
    const boxes = await page.evaluate(() => {
      const panel = [...document.querySelectorAll('div')].find((d) => d.className.includes('flex-1') && d.textContent.includes('Add a study session'));
      const circles = [...panel.querySelectorAll('span.rounded-full')].filter((e) => e.className.includes('h-[24px]'));
      return circles.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}@x${Math.round(r.left)}`; });
    });
    console.log(scheme, boxes.join('  '));
    await page.screenshot({ path: `${out}/markers-${scheme}.png` });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
