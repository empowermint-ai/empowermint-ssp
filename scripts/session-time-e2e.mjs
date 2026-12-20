// Dev-only: session time picker, Your Progress card, lead-time setting and session reminders. Throwaway account (always deleted).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const rest = (m, p, b) => fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${p}`, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }).then((r) => r.json().catch(() => null));
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783996${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const errors = [];
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });

  // --- session time picker
  await page.getByRole('button', { name: /^Study Plan|Your Study Plan/ }).first().click().catch(() => {});
  await page.getByRole('button', { name: /^Set a study time for/ }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/time-sheet.png` });
  await page.getByRole('button', { name: /Evening/ }).click();
  await page.getByRole('button', { name: 'Save time' }).click();
  await page.waitForTimeout(1200);
  check(await page.getByText('18:00').first().isVisible(), 'chosen time (18:00) shows on the session row');
  const rows = await rest('GET', `daily_plans?user_id=eq.${acct.id}&suggested_start_time=not.is.null&select=suggested_start_time,remind,remind_set_at`);
  check(rows.length === 1 && rows[0].remind === true && rows[0].suggested_start_time.startsWith('18:00'), 'saved in the database with remind on');
  await page.screenshot({ path: `${out}/time-set.png` });

  // clear it again
  await page.getByRole('button', { name: /^Set a study time for/ }).first().click();
  await page.getByRole('button', { name: 'Clear time' }).click();
  await page.waitForTimeout(1000);
  const cleared = await rest('GET', `daily_plans?user_id=eq.${acct.id}&suggested_start_time=not.is.null&select=id`);
  check(cleared.length === 0, 'clearing the time removes it');

  // --- progress card
  await page.reload({ waitUntil: 'networkidle' });
  const card = page.getByRole('button', { name: /Your Progress/ }).first();
  check(await card.isVisible(), 'Your Progress card is on Home');
  check(/0 of 3 sessions this week/.test(await card.innerText()), `summary line: ${(await card.innerText()).replace(/\n/g, ' | ')}`);
  await card.click();
  await page.waitForTimeout(400);
  check((await page.getByRole('progressbar').count()) === 3, 'one bar per subject (3)');
  check(await page.getByText(/Exam in 21 days/).first().isVisible(), 'days to exam shown');
  await page.screenshot({ path: `${out}/progress.png`, fullPage: true });

  // --- lead time setting via the API
  const post = (body) => page.evaluate((b) => fetch('/api/push/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.status), body);
  check((await post({ leadMinutes: 60 })) === 200, 'lead time 60 accepted');
  check((await post({ leadMinutes: 45 })) === 400, 'lead time 45 rejected');
  const got = await page.evaluate(() => fetch('/api/push/settings').then((r) => r.json()));
  check(got.leadMinutes === 60, 'lead time reads back as 60');

  // --- session reminder: 50 min ahead is inside a 60-minute lead, outside the default 30
  const sa = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).reduce((o, p) => ({ ...o, [p.type]: p.value }), {});
  const now = new Date();
  const lt = sa(now), at = sa(new Date(now.getTime() + 50 * 60000));
  const quiet = Number(lt.hour) < 6 || Number(lt.hour) >= 22 || Number(at.hour) < 6 || Number(at.hour) >= 22;
  await rest('PATCH', `users?id=eq.${acct.id}`, { push_enabled: true, push_timezone: 'Africa/Johannesburg' });
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  await rest('POST', 'push_subscriptions', { user_id: acct.id, endpoint: 'https://127.0.0.1:9/fake', p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') });
  const plan = await rest('GET', `daily_plans?user_id=eq.${acct.id}&select=id&limit=1`);
  await rest('PATCH', `daily_plans?id=eq.${plan[0].id}`, { plan_date: `${at.year}-${at.month}-${at.day}`, suggested_start_time: `${at.hour}:${at.minute}`, remind: true, remind_set_at: new Date(now.getTime() - 3600000).toISOString() });
  const auth = { headers: { Authorization: `Bearer ${env.PUSH_CRON_SECRET}` } };
  await rest('PATCH', `users?id=eq.${acct.id}`, { reminder_lead_minutes: 30 });
  const r30 = await (await fetch(`${base}/api/cron/todo-reminders`, auth)).json();
  console.log('lead 30 ->', JSON.stringify(r30));
  check(r30.learners >= 1 && r30.sent === 0 && r30.failed === 0 && !(r30.reasons ?? []).includes('quiet-hours'), 'lead 30: 50 minutes ahead is NOT due yet');
  await rest('PATCH', `users?id=eq.${acct.id}`, { reminder_lead_minutes: 60 });
  const r60 = await (await fetch(`${base}/api/cron/todo-reminders`, auth)).json();
  console.log('lead 60 ->', JSON.stringify(r60));
  if (quiet) check((r60.reasons ?? []).includes('quiet-hours'), 'quiet hours respected right now');
  else check(r60.failed === 1 || r60.sent === 1, 'lead 60: the session reminder reaches the sending step');
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
