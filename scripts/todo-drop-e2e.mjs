// Dev-only: the Home to-do list is a drop-down like the study plan. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783995${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  const today = new Date().toISOString().slice(0, 10);
  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos`, { method: 'POST', headers: H, body: JSON.stringify([
    { learner_id: acct.id, text: 'Buy a calculator', due_date: today, due_time: null, remind: false },
    { learner_id: acct.id, text: 'Hand in form', due_date: today, due_time: null, remind: false },
  ]) });
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  const head = page.getByRole('button', { name: /^Your To Do List/ }).first();
  check(await head.isVisible() && /2 things left/.test(await head.innerText()), `collapsed with summary (${(await head.innerText()).replace(/\n/g, ' | ')})`);
  check(!(await page.getByText('Buy a calculator').isVisible().catch(() => false)), 'the list is hidden while collapsed');
  await page.screenshot({ path: `${out}/todo-closed.png` });
  await head.click();
  check(await page.getByText('Buy a calculator').isVisible(), 'tapping the heading opens the list');
  await page.screenshot({ path: `${out}/todo-open.png` });
  await head.click();
  check(!(await page.getByText('Buy a calculator').isVisible().catch(() => false)), 'tapping again closes it');
  // + Add opens the sheet and the list opens after adding
  await page.getByRole('button', { name: 'Add a to-do' }).click();
  await page.getByPlaceholder('What do you need to do?').fill('Pack my bag');
  await page.getByRole('button', { name: 'Add to-do' }).click();
  await page.waitForTimeout(1200);
  check(await page.getByText('Pack my bag').isVisible(), 'after adding, the list opens and shows the new to-do');
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
