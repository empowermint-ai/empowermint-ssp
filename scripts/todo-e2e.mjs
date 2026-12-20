// Dev-only: walks the to-do flow on a throwaway account (always deleted). node scripts/todo-e2e.mjs http://localhost:3000 <outdir>
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';

const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const mobile = `+2783999${Math.floor(1000 + Math.random() * 8999)}`;
const acct = await db.createUser({ mobile, username: 'Tester', withData: true });
const errors = [];
const check = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); };
try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    // Fake speech so the voice path can be exercised headlessly.
    await ctx.addInitScript(() => {
      class FakeSR {
        start() { this.onresult?.({ results: [[{ transcript: 'Submit history assignment tomorrow at 5pm' }]] }); setTimeout(() => this.onend?.(), 50); }
        stop() {} abort() {}
      }
      window.webkitSpeechRecognition = FakeSR; window.SpeechRecognition = FakeSR;
    });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Your To Do List/ }).first().click();
    await page.screenshot({ path: `${out}/${scheme}-1-empty.png`, fullPage: true });

    await page.getByRole('button', { name: 'Add a to-do' }).click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${scheme}-2-sheet.png` });

    await page.getByRole('button', { name: 'Tap to speak your to-do' }).click();
    await page.waitForTimeout(300);
    const heard = await page.getByPlaceholder('What do you need to do?').inputValue();
    check(heard.includes('history'), `voice fills the field (${heard})`);
    check(await page.getByText(/Got it: Tomorrow, 17:00/).isVisible(), 'understood line shows Tomorrow, 17:00');
    await page.getByPlaceholder('Anything to remember? (optional)').fill('Chapter 4 only');
    await page.screenshot({ path: `${out}/${scheme}-3-understood.png` });
    await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByText('Submit history assignment').waitFor();

    // typed one for today
    await page.getByRole('button', { name: 'Add a to-do' }).click();
    await page.getByPlaceholder('What do you need to do?').fill('Pack maths textbook');
    await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByText('Pack maths textbook').waitFor();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${out}/${scheme}-4-list.png`, fullPage: true });

    const rows = await db.rows?.(acct.id);
    await page.getByRole('checkbox', { name: /Pack maths textbook/ }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${scheme}-5-celebrate.png`, clip: { x: 0, y: 380, width: 390, height: 460 } });
    await page.waitForTimeout(1800);
    check((await page.getByRole('checkbox', { name: /Mark Pack maths textbook as not done/ }).getAttribute('aria-checked')) === 'true', 'completed row is checked');
    await page.screenshot({ path: `${out}/${scheme}-6-after.png`, fullPage: true });
    await page.getByText('Submit history assignment').click();
    await page.getByText('Chapter 4 only').waitFor();
    check(true, 'tap row reveals note');

    // persisted?
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Your To Do List/ }).first().click();
    await page.getByText('Pack maths textbook').waitFor();
    check(await page.getByRole('checkbox', { name: /Mark Pack maths textbook as not done/ }).isVisible(), 'completion persisted after reload');
    await ctx.close();
    if (scheme === 'light') {
      const log = await (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/activity_log?learner_id=eq.${acct.id}&select=event_type`, { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } })).json();
      const types = log.map((r) => r.event_type).sort().join(',');
      check(types.includes('todo_added') && types.includes('todo_completed'), `activity_log has ${types}`);
    }
    // clear todos between schemes
    await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}`, { method: 'DELETE', headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
  }
} catch (e) {
  console.log('ERROR', e.message.split('\n')[0]);
} finally {
  await db.deleteUser(acct.id);
  await browser.close();
  console.log('console errors:', errors.length ? errors : 'none');
}
