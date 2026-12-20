// Dev-only: edit a to-do from the Home list, throwaway account (always deleted).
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
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Your To Do List/ }).first().click();
    if (scheme === 'light') {
      await page.getByRole('button', { name: 'Add a to-do' }).click();
      await page.getByPlaceholder('What do you need to do?').fill('Read chapter two');
      await page.getByRole('button', { name: 'Add to-do', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      await page.getByRole('button', { name: 'Edit Read chapter two' }).click();
      const dlg = page.getByRole('dialog');
      await dlg.waitFor();
      await dlg.getByPlaceholder('What do you need to do?').fill('Read chapters two and three');
      await dlg.getByRole('button', { name: 'Save changes' }).click();
      await dlg.waitFor({ state: 'detached' });
      check(await page.getByText('Read chapters two and three').isVisible(), 'edited on Home: the new wording shows');
      const r = await (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos?learner_id=eq.${acct.id}&select=text`, { headers: H })).json();
      check(r.length === 1 && r[0].text === 'Read chapters two and three', 'saved, and still one to-do (not a copy)');
    }
    await page.screenshot({ path: `${out}/home-edit-${scheme}.png` });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
