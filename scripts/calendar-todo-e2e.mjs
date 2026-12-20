// Dev-only: to-dos in the Calendar, both ways in, throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` };
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    if (scheme === 'light') {
      // 1) added from the Home list, for tomorrow
      await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Add a to-do' }).click();
      await page.getByPlaceholder('What do you need to do?').fill('Buy a calculator tomorrow at 10am');
      await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
    }
    await page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const dayBtn = page.locator('button', { hasText: new RegExp(`^${tomorrow.getDate()}$`) }).first();
    if (scheme === 'light') {
      await dayBtn.click();
      check(await page.getByText('Buy a calculator').isVisible(), 'to-do added on Home shows on its date in the Calendar');
      check(await page.getByText('10:00').isVisible(), 'its time shows too');
      // 2) added from the Calendar for the selected day
      await page.getByRole('button', { name: '+ Add a to-do' }).click();
      await page.getByPlaceholder('What do you need to do?').fill('Hand in the form');
      await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      check(await page.getByText('Hand in the form').isVisible(), 'to-do added in the Calendar shows on the picked date');
      const rows = await (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}&select=text,due_date`, { headers: H })).json();
      const want = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
      check(rows.length === 2 && rows.every((r) => r.due_date === want), `both saved for tomorrow (${rows.map((r) => r.due_date)})`);
      // tick one in the calendar
      await page.getByRole('checkbox', { name: /Hand in the form/ }).click();
      await page.waitForTimeout(600);
      const done = await (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}&text=eq.Hand in the form&select=completed`, { headers: H })).json();
      check(done[0]?.completed === true, 'ticking it in the Calendar saves');
      // 3) the Home list has the Calendar one too
      await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /^Your To Do List/ }).first().click();
      check(await page.getByText('Buy a calculator').isVisible(), 'Home list still shows the open to-do');
      await page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
    }
    await dayBtn.click();
    await page.screenshot({ path: `${out}/cal-${scheme}.png` });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
