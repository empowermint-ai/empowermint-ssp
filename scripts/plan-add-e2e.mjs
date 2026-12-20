// Dev-only: Your Study Plan header + Add flow on a throwaway account (always deleted).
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
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    const sizes = await page.evaluate(() => {
      const f = (t) => [...document.querySelectorAll('h2, span')].find((e) => e.textContent.trim() === t && e.children.length === 0);
      const px = (e) => e && getComputedStyle(e).fontSize + '/' + getComputedStyle(e).fontWeight;
      return [px(f('Your To Do List')), px(f('Your Study Plan'))];
    });
    check(sizes[0] && sizes[0] === sizes[1], `heading sizes match: ${sizes.join(' vs ')}`);
    const addBtns = page.getByRole('button', { name: '+ Add another session' });
    check(await addBtns.isVisible(), '+ Add sits in the plan header');
    check(!(await page.getByText('+ Add another session', { exact: true }).isVisible().catch(() => false)), 'old bottom link is gone');
    await addBtns.click();
    await page.screenshot({ path: `${out}/a-${scheme}-1-picking.png`, clip: { x: 0, y: 0, width: 390, height: 760 } });
    const before = await page.getByText(/of \d+ done/).innerText();
    await page.locator('.todo-in button', { hasText: 'Mathematics' }).click();
    await page.getByText(/0 of 4 done/).waitFor({ timeout: 8000 });
    check(true, `session added while collapsed: "${before}" -> 0 of 4 done`);
    check(!(await page.locator('.todo-in button', { hasText: 'Mathematics' }).isVisible().catch(() => false)), 'picker closes after adding');
    await page.reload({ waitUntil: 'networkidle' });
    check(await page.getByText(/0 of 4 done/).isVisible(), 'added session persisted after reload');
    await page.screenshot({ path: `${out}/a-${scheme}-2-after.png`, clip: { x: 0, y: 0, width: 390, height: 760 } });
    await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/daily_plans?user_id=eq.${acct.id}&is_auto_generated=eq.false`, { method: 'DELETE', headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('console errors:', errors.length ? errors : 'none'); }
