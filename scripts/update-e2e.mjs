// Dev-only: new-version banner + "Check for updates" row, throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783999${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(5500);
  check((await page.getByText('A fresh version is ready.').count()) === 0, 'same version live: no banner');
  // Pretend a new deploy went out.
  let reloads = 0;
  await page.route('**/api/version*', (r) => r.fulfill({ json: { build: 'newer-build-123' } }));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByText('A fresh version is ready.').waitFor({ timeout: 8000 });
  check(true, 'new deploy detected: banner appears when the app comes back to the front');
  await page.screenshot({ path: `${out}/update-banner.png` });
  page.on('framenavigated', () => reloads++);
  await Promise.all([page.waitForNavigation({ timeout: 15000 }), page.getByRole('button', { name: 'Refresh' }).click()]);
  check(reloads >= 1, 'tapping Refresh reloads the app');
  // Profile row, up to date
  await page.unroute('**/api/version*');
  await page.goto(`${base}/profile`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Check for updates/ }).click();
  await page.getByText('You have the latest').waitFor({ timeout: 8000 });
  check(true, 'Profile > Check for updates says you are on the latest');
  await page.screenshot({ path: `${out}/update-profile.png` });
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
