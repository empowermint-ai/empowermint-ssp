// Dev-only: two calculators in Learn + white selected text, on a throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const errors = [];
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
    const tab = page.getByRole('tab', { name: 'Exam Prep' });
    check((await tab.evaluate((e) => getComputedStyle(e).color)) === 'rgb(255, 255, 255)', 'selected tab text is white');
    await page.getByRole('tab', { name: 'Calculator' }).click();
    const sci = page.getByRole('button', { name: /Scientific calculator/ });
    const fin = page.getByRole('button', { name: /Financial calculator/ });
    const [a, b] = [await sci.boundingBox(), await fin.boundingBox()];
    check(a && b && b.y > a.y && Math.abs(a.x - b.x) < 2, `two cards stacked (sci y=${Math.round(a.y)}, fin y=${Math.round(b.y)})`);
    await page.screenshot({ path: `${out}/k-${scheme}-1-learn-calc.png`, clip: { x: 0, y: 20, width: 390, height: 300 } });
    await sci.click();
    await page.waitForURL('**/calculator?type=scientific');
    await page.getByText('Scientific calculator').first().waitFor({ timeout: 20000 });
    check(true, 'scientific opens');
    await page.goto(`${base}/learn?tab=calculator`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Financial calculator/ }).click();
    await page.waitForURL('**/calculator?type=financial');
    await page.getByText('Financial calculator').first().waitFor({ timeout: 20000 });
    check(true, 'financial opens (even for a school learner)');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/k-${scheme}-2-financial.png` });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('console errors:', errors.length ? errors : 'none'); }
