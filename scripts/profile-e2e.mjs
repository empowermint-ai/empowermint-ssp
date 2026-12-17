// Dev-only: Profile screen check on a throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const errors = [];
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
try {
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.waitForURL('**/profile');
    await page.getByRole('heading', { name: 'Tester' }).waitFor({ timeout: 30000 });
    check(await page.getByRole('heading', { name: 'Tester' }).isVisible(), 'gear opens Profile with name');
    check(await page.getByText('Free plan').isVisible() && await page.getByText('No card on file').isVisible(), 'plan + payment cards show');
    await page.screenshot({ path: `${out}/p-${scheme}-1.png`, fullPage: true });
    await page.getByRole('button', { name: /Notifications/ }).click();
    await page.getByRole('dialog').waitFor();
    check(true, 'Notifications opens reminder sheet');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Account and parent updates/ }).click();
    await page.waitForURL('**/account');
    check(true, 'Account row opens /account');
    await page.goto(`${base}/profile`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Log out' }).click();
    await page.waitForURL((u) => u.pathname === '/');
    check(true, 'Log out returns to welcome');
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('console errors:', errors.length ? errors : 'none'); }
