// Dev-only: screenshots of the four controls for before/after comparison (throwaway account, always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out, tag] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const errors = [];
try {
  const today = new Date().toISOString().slice(0, 10);
  const mk = (text, completed) => ({ learner_id: acct.id, text, due_date: today, due_time: '14:00', completed, completed_at: completed ? new Date().toISOString() : null });
  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos`, { method: 'POST', headers: H, body: JSON.stringify([mk('Hand in history assignment', false), mk('Pack maths textbook', false), mk('Email Ms Naidoo', true)]) });
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    await ctx.addInitScript(() => { window.webkitSpeechRecognition = window.SpeechRecognition = class { start() {} stop() {} abort() {} }; });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByText('Hand in history assignment').waitFor();
    await page.screenshot({ path: `${out}/${tag}-${scheme}-1-home.png`, clip: { x: 0, y: 90, width: 390, height: 480 } });
    await page.getByRole('button', { name: 'Add a to-do' }).click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${tag}-${scheme}-2-sheet.png`, clip: { x: 0, y: 200, width: 390, height: 300 } });
    await page.keyboard.press('Escape');
    await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/${tag}-${scheme}-3-learn.png`, clip: { x: 0, y: 20, width: 390, height: 200 } });
    await page.goto(`${base}/subjects/manage`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/${tag}-${scheme}-4-manage.png`, clip: { x: 0, y: 160, width: 390, height: 160 } });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('done; errors:', errors.length ? errors : 'none'); }
