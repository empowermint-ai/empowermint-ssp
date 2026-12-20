// Dev-only: done segments of the study-plan strip use the brand done-green. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783994${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
try {
  const plan = await db.plan(acct.id);
  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/daily_plans?id=eq.${plan[0].id}`, { method: 'PATCH', headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ completed: true }) });
  for (const scheme of ['light', 'dark']) {
    const ctx = await newContext(browser, { base, scheme });
    const page = await ctx.newPage();
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    const colour = await page.locator('section span.flex-1.h-\\[6px\\]').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    console.log(scheme, 'first segment colour:', colour);
    await page.screenshot({ path: `${out}/strip-${scheme}.png`, clip: { x: 0, y: 150, width: 390, height: 500 } });
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
