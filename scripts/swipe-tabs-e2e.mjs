// Dev-only: swipe between tabs on Learn and Manage, with a throwaway account (always deleted).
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
  const cdp = await ctx.newCDPSession(page);
  await login(page, base, acct);
  const swipe = async (x1, y1, x2, y2) => {
    const pt = (x, y) => [{ x, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x1, y1) });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x1 + ((x2 - x1) * i) / 6, y1 + ((y2 - y1) * i) / 6) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
  };
  const selected = () => page.locator('[role=tab][aria-selected=true]').first().innerText();

  await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
  check((await selected()) === 'Exam Prep', 'Learn starts on Exam Prep');
  await swipe(300, 500, 80, 510);
  check((await selected()) === 'Book', 'swipe left -> Book');
  await swipe(300, 500, 80, 500); await swipe(300, 500, 80, 500);
  check((await selected()) === 'Calculator', 'two more swipes -> Calculator');
  await swipe(300, 500, 80, 500);
  check((await selected()) === 'Calculator', 'last tab stops, does not wrap');
  await swipe(100, 500, 320, 500);
  check((await selected()) === 'Career', 'swipe right -> back to Career');
  await swipe(200, 300, 150, 620);
  check((await selected()) === 'Career', 'mostly-vertical scroll does not switch');
  await swipe(200, 500, 170, 500);
  check((await selected()) === 'Career', 'tiny drag does not switch');
  await page.getByRole('tab', { name: 'Book' }).click();
  check((await selected()) === 'Book', 'tapping still works');
  check(page.url().includes('tab=book'), 'URL follows the tab');
  await page.screenshot({ path: `${out}/swipe-learn.png` });

  await page.goto(`${base}/subjects/manage`, { waitUntil: 'networkidle' });
  const heading = () => page.locator('button', { hasText: /./ }).filter({ has: page.locator(':scope') }).count();
  const textNow = async () => (await page.locator('body').innerText());
  await swipe(300, 600, 80, 600);
  check((await textNow()).includes('Exam') , 'Manage: swipe left moves on (dates tab)');
  await swipe(300, 600, 80, 600);
  await swipe(100, 600, 320, 600);
  await swipe(100, 600, 320, 600);
  await page.screenshot({ path: `${out}/swipe-manage.png` });
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
