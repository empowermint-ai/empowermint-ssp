// Dev-only: Home / Learn / reskin check on a throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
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
    const todoY = (await page.getByRole('heading', { name: 'To-do' }).boundingBox()).y;
    const planY = (await page.getByRole('button', { name: /Today.s plan/ }).boundingBox()).y;
    check(todoY < planY, `to-do (${Math.round(todoY)}) above plan card (${Math.round(planY)})`);
    check(!(await page.getByText('Mathematics').first().isVisible().catch(() => false)), 'subject list hidden until expanded');
    check(await page.getByText(/0 of 3 done · Next: Mathematics/).isVisible(), 'collapsed summary shows progress + next');
    await page.screenshot({ path: `${out}/r-${scheme}-1-home.png`, fullPage: true });
    await page.getByRole('button', { name: /Today.s plan/ }).click();
    await page.getByText('Mathematics').first().waitFor();
    await page.screenshot({ path: `${out}/r-${scheme}-2-home-open.png`, fullPage: true });

    await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
    check(await page.getByText('Practice your exam timing').isVisible(), 'Exam Prep tab shows exam timer');
    await page.screenshot({ path: `${out}/r-${scheme}-3-learn.png` });
    for (const [name, text] of [['Book', 'Learner Plus is on its way'], ['Career', 'Career explorer is coming'], ['Calculator', 'Scientific or financial']]) {
      await page.getByRole('tab', { name }).click();
      check(await page.getByText(text).isVisible(), `${name} tab shows its content`);
    }
    const navLabels = await page.getByRole('navigation').first().innerText();
    check(navLabels.replace(/\s+/g, ' ').trim() === 'Plan Learn Calendar Manage', `nav order: ${navLabels.replace(/\s+/g, ' ').trim()}`);

    await page.goto(`${base}/calendar`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/r-${scheme}-4-calendar.png` });
    await page.goto(`${base}/subjects/manage`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/r-${scheme}-5-manage.png` });
    await page.goto(`${base}/exam-timer/setup`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/r-${scheme}-6-examtimer.png` });
    const play = (await db.plan(acct.id))[0];
    await page.goto(`${base}/timer/${play.id}`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/r-${scheme}-7-timer.png` });
    await page.goto(`${base}/calculator`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/r-${scheme}-8-calc.png` });
    await ctx.close();
    const ctx2 = await newContext(browser, { base, scheme });
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    await p2.goto(`${base}/login`, { waitUntil: 'networkidle' });
    await p2.screenshot({ path: `${out}/r-${scheme}-9-login.png` });
    await ctx2.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); console.log('console errors:', errors.length ? errors : 'none'); }
