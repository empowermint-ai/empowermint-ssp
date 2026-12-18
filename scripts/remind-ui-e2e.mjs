// Dev-only: "Remind me" row + white mic icon on a throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` };
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const errors = [];
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
try {
  for (const [label, pushOn] of [['off', false], ['on', true]]) {
    const ctx = await newContext(browser, { base, scheme: label === 'on' ? 'dark' : 'light' });
    await ctx.addInitScript((on) => {
      window.webkitSpeechRecognition = window.SpeechRecognition = class { start() {} stop() {} abort() {} };
      if (on) {
        Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => ({}), addEventListener() {}, ready: Promise.resolve({ pushManager: { getSubscription: async () => ({}) } }) }, configurable: true });
      }
    }, pushOn);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    if (pushOn) await page.route('**/api/push/settings', (r) => r.request().method() === 'GET' ? r.fulfill({ json: { enabled: true, hour: 14 } }) : r.continue());
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Add a to-do' }).click();
    await page.getByRole('dialog').waitFor();
    const iconColor = await page.getByRole('button', { name: 'Tap to speak your to-do' }).evaluate((e) => getComputedStyle(e).color);
    check(iconColor === 'rgb(255, 255, 255)', `mic icon is white (${iconColor})`);
    await page.getByPlaceholder('What do you need to do?').fill('Call gran tomorrow at 5pm');
    await page.waitForTimeout(500);
    if (!pushOn) {
      await page.getByText('Turn on notifications to get reminders').waitFor({ timeout: 20000 });
      check(true, 'notifications off: offers to turn them on');
      await page.screenshot({ path: `${out}/m-off.png` });
    } else {
      const sw = page.getByRole('switch');
      await sw.waitFor();
      check((await sw.getAttribute('aria-checked')) === 'true', 'time said by learner -> Remind me defaults ON');
      await page.screenshot({ path: `${out}/m-on.png` });
      await page.getByPlaceholder('What do you need to do?').fill('Pack bag');
      await page.waitForTimeout(300);
      check((await sw.getAttribute('aria-checked')) === 'false', 'default 14:00 time -> Remind me stays OFF');
      await sw.click();
      check((await sw.getAttribute('aria-checked')) === 'true', 'learner can switch it on');
      await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      const rows = await (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}&select=text,remind,due_time`, { headers: H })).json();
      check(rows.length === 1 && rows[0].remind === true && !!rows[0].due_time, `saved with remind=true (${JSON.stringify(rows[0])})`);
    }
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('page errors:', errors.length ? errors : 'none'); }
