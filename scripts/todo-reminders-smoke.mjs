// Dev-only: smoke test of the two senders with a throwaway learner and a fake device (always deleted).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { admin } from './i18n/qa-lib.mjs';
const [base] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const rest = (m, p, b) => fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${p}`, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }).then((r) => r.json().catch(() => null));
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const sa = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).reduce((o, p) => ({ ...o, [p.type]: p.value }), {});
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: false });
try {
  const now = new Date();
  const lt = sa(now);
  const in20 = sa(new Date(now.getTime() + 20 * 60000));
  const quiet = Number(lt.hour) < 6 || Number(lt.hour) >= 22;
  await rest('PATCH', `users?id=eq.${acct.id}`, { push_enabled: true, push_hour: Number(lt.hour), push_timezone: 'Africa/Johannesburg', push_last_sent_on: null });
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  await rest('POST', 'push_subscriptions', { user_id: acct.id, endpoint: 'https://127.0.0.1:9/fake', p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') });
  const todos = await rest('POST', 'todos', [
    { learner_id: acct.id, text: 'Reminder me', due_date: `${in20.year}-${in20.month}-${in20.day}`, due_time: `${in20.hour}:${in20.minute}`, remind: true, created_at: new Date(now.getTime() - 3600000).toISOString() },
    { learner_id: acct.id, text: 'No reminder', due_date: `${in20.year}-${in20.month}-${in20.day}`, due_time: `${in20.hour}:${in20.minute}`, remind: false, created_at: new Date(now.getTime() - 3600000).toISOString() },
    { learner_id: acct.id, text: 'Due today list item', due_date: `${lt.year}-${lt.month}-${lt.day}`, due_time: null, remind: false, created_at: new Date(now.getTime() - 3600000).toISOString() },
  ]);
  check(Array.isArray(todos) && todos.length === 3, 'seeded 3 todos (remind column exists)');
  const auth = { headers: { Authorization: `Bearer ${env.PUSH_CRON_SECRET}` } };
  const unauth = await fetch(`${base}/api/cron/todo-reminders`);
  check(unauth.status === 401, 'task sender rejects calls without the secret');
  const r1 = await (await fetch(`${base}/api/cron/todo-reminders`, auth)).json();
  console.log('todo-reminders ->', JSON.stringify(r1));
  check(r1.ok === true && r1.candidates >= 1, 'task sender found the opted-in task (and ignored the other)');
  if (quiet) check((r1.reasons ?? []).includes('quiet-hours'), 'quiet hours respected right now');
  else check(r1.failed === 1 || r1.sent === 1, 'task sender reached the sending step with a built message');
  const after = await rest('GET', `todos?learner_id=eq.${acct.id}&select=text,reminder_sent_at`);
  check(after.every((t) => t.reminder_sent_at === null), 'nothing marked as sent (the fake device cannot receive)');
  const r2 = await (await fetch(`${base}/api/cron/daily-push`, auth)).json();
  console.log('daily-push ->', JSON.stringify(r2));
  check(r2.ok === true && r2.due >= 1, 'daily sender treats the learner as due');
  check(!(r2.reasons ?? []).some((x) => String(x).startsWith('no-plan') || x === 'all-done'), 'daily sender did NOT skip: today to-do keeps it alive with no study plan');
} catch (e) { console.log('ERROR', e.message); }
finally {
  await rest('DELETE', `push_subscriptions?user_id=eq.${acct.id}`);
  await db.deleteUser(acct.id);
}
