// Dev-only: headings, sheet, mic size and done-green check on a throwaway account (always deleted).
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
    await ctx.addInitScript(() => { window.webkitSpeechRecognition = window.SpeechRecognition = class { start() {} stop() {} abort() {} }; });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    check(await page.getByRole('heading', { name: 'Your To Do List' }).isVisible(), 'heading reads Your To Do List');
    check(await page.getByRole('button', { name: /Your Study Plan/ }).isVisible(), 'plan card reads Your Study Plan');
    await page.getByRole('button', { name: 'Add a to-do' }).click();
    const dlg = page.getByRole('dialog', { name: "Let's do this" });
    await dlg.waitFor();
    check(await page.getByRole('heading', { name: "Let's do this" }).isVisible(), "sheet heading reads Let's do this");
    const box = await page.getByRole('button', { name: 'Tap to speak your to-do' }).boundingBox();
    check(Math.round(box.width) === 52, `mic is ${Math.round(box.width)}px wide`);
    await page.getByPlaceholder('What do you need to do?').fill('Pack maths textbook');
    await page.screenshot({ path: `${out}/c-${scheme}-1-sheet.png` });
    await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
    await dlg.waitFor({ state: 'detached' });
    await page.getByRole('checkbox', { name: /Pack maths textbook/ }).click();
    await page.waitForTimeout(1800);
    const bg = await page.getByRole('checkbox', { name: /not done/ }).locator('span').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    check(bg === 'rgb(0, 61, 32)', `ticked circle is #003D20 (${bg})`);
    await page.screenshot({ path: `${out}/c-${scheme}-2-done.png`, clip: { x: 0, y: 80, width: 390, height: 300 } });
    await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}`, { method: 'DELETE', headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('console errors:', errors.length ? errors : 'none'); }
