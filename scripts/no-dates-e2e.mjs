// Dev-only: a learner with no exam dates still lands on the plan page. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783998${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const h = { apikey: key, Authorization: `Bearer ${key}` };
  for (const s of acct.subjects) await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/exam_dates?subject_id=eq.${s.id}`, { method: 'DELETE', headers: h });
  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/daily_plans?user_id=eq.${acct.id}`, { method: 'DELETE', headers: h });
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  check(page.url().endsWith('/dashboard'), `stays on the plan page (${page.url().replace(base, '')})`);
  check(await page.getByText('Your To Do List').first().isVisible(), 'to-do list shown');
  check(await page.getByText('Your Study Plan').first().isVisible(), 'study plan shown');
  await page.getByRole('button', { name: /^Your Study Plan/ }).first().click();
  check(await page.getByText(/finished all your current exams/).isVisible(), 'friendly all-exams-done note shown');
  await page.screenshot({ path: `${out}/no-dates.png` });
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
