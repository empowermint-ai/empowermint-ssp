// Dev-only: the orange play circle on a study session has a white arrow. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783989${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
try {
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  await login(page, base, acct);
  await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /^Your Study Plan/ }).first().click();
  await page.waitForTimeout(400);
  const fill = await page.locator('span.bg-orange svg path').first().getAttribute('fill');
  console.log(fill === 'white' ? 'PASS' : 'FAIL', 'play arrow fill:', fill);
  await page.screenshot({ path: `${out}/play-white.png`, clip: { x: 0, y: 300, width: 390, height: 360 } });
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
