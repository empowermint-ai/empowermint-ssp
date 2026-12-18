// Dev-only: edit and delete to-dos from the Calendar, throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
const rows = async (q) => (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}&${q}`, { headers: H })).json();
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  const ymd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  const s = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos`, { method: 'POST', headers: H, body: JSON.stringify([
    { learner_id: acct.id, text: 'Old wording', due_date: s(ymd(1)), due_time: '09:00', note: 'first note' },
    { learner_id: acct.id, text: 'Delete me quickly', due_date: s(ymd(1)), due_time: null, note: null },
    { learner_id: acct.id, text: 'Delete me in sheet', due_date: s(ymd(1)), due_time: null, note: null },
  ]) });
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, base, acct);
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: new RegExp(`^${ymd(1).getDate()}$`) }).first().click();

  await page.getByRole('button', { name: 'Edit Old wording' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  check((await dlg.getByRole('heading').innerText()) === 'Edit to-do', 'edit sheet opens with its own title');
  check((await dlg.getByPlaceholder('What do you need to do?').inputValue()) === 'Old wording', 'text is pre-filled');
  check((await dlg.getByLabel('Note').inputValue()) === 'first note', 'note is pre-filled');
  await dlg.getByPlaceholder('What do you need to do?').fill('New wording tomorrow at 5pm');
  await dlg.getByLabel('Time').fill('16:30');
  await dlg.getByLabel('Note').fill('changed note');
  await page.screenshot({ path: `${out}/edit-sheet.png` });
  await dlg.getByRole('button', { name: 'Save changes' }).click();
  await dlg.waitFor({ state: 'detached' });
  check(await page.getByText('New wording tomorrow at 5pm').isVisible(), 'edited text shows on the day');
  const r = (await rows('text=like.New*&select=text,due_date,due_time,note'))[0];
  check(r && r.text === 'New wording tomorrow at 5pm' && r.due_time === '16:30:00' && r.note === 'changed note' && r.due_date === s(ymd(1)), `saved exactly as typed, date untouched (${JSON.stringify(r)})`);

  // move it to another day: the calendar follows it
  await page.getByRole('button', { name: /Edit New wording/ }).click();
  await dlg.waitFor();
  const target = s(ymd(3));
  await dlg.locator('input[type=date]').fill(target);
  await dlg.getByRole('button', { name: 'Save changes' }).click();
  await dlg.waitFor({ state: 'detached' });
  check(await page.getByText('New wording tomorrow at 5pm').isVisible(), 'moved to a new day: calendar jumps there');
  check((await rows('text=like.New*&select=due_date'))[0]?.due_date === target, 'new date saved');

  // delete: quick x on a row
  await page.locator('button', { hasText: new RegExp(`^${ymd(1).getDate()}$`) }).first().click();
  await page.getByRole('button', { name: 'Remove Delete me quickly' }).click();
  await page.waitForTimeout(500);
  check((await rows('text=eq.Delete me quickly&select=id')).length === 0 && !(await page.getByText('Delete me quickly').count()), 'quick delete removes it');
  // delete: from inside the sheet
  await page.getByRole('button', { name: 'Edit Delete me in sheet' }).click();
  await dlg.waitFor();
  await dlg.getByRole('button', { name: 'Delete to-do' }).click();
  await dlg.waitFor({ state: 'detached' });
  check((await rows('text=eq.Delete me in sheet&select=id')).length === 0 && !(await page.getByText('Delete me in sheet').count()), 'delete inside the sheet removes it');
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
