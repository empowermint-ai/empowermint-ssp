// Dev-only: after changing the to-do list, leaving Home and coming back still shows the change. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783990${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Add a to-do' }).click();
  await page.getByPlaceholder('What do you need to do?').fill('Pack my bag');
  await page.getByRole('button', { name: 'Add to-do' }).click();
  await page.getByText('Pack my bag').waitFor();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('link', { name: 'Calendar' }).click();
    await page.waitForURL(/calendar/);
    await page.getByRole('link', { name: 'Plan' }).click();
    await page.waitForURL(/dashboard/);
    await page.getByRole('button', { name: /^Your To Do List/ }).first().click();
    const shown = await page.getByText('Pack my bag').waitFor({ timeout: 6000 }).then(() => true, () => false);
    check(shown, `back on Home (visit ${i + 1}): the to-do added a moment ago is still there`);
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
