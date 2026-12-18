// Dev-only: drag a finger across the Learn/Manage option bars, throwaway account (always deleted).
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
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const dragBar = async (fromTab, toTab, steps = 8) => {
    const a = await page.getByRole('tab', { name: fromTab }).boundingBox();
    const b = await page.getByRole('tab', { name: toTab }).boundingBox();
    const y = a.y + a.height / 2, x1 = a.x + a.width / 2, x2 = b.x + b.width / 2;
    await touch('touchStart', x1, y);
    for (let i = 1; i <= steps; i++) await touch('touchMove', x1 + ((x2 - x1) * i) / steps, y);
    await touch('touchEnd');
    await page.waitForTimeout(450);
  };
  const selected = () => page.locator('[role=tab][aria-selected=true]').first().innerText();

  await page.goto(`${base}/learn`, { waitUntil: 'networkidle' });
  await dragBar('Exam Prep', 'Calculator');
  check((await selected()) === 'Calculator', 'Learn: dragging a finger along the bar from Exam Prep to Calculator lands on Calculator');
  const pill = await page.locator('.seg-pill').boundingBox();
  const calc = await page.getByRole('tab', { name: 'Calculator' }).boundingBox();
  check(Math.abs(pill.x + pill.width / 2 - (calc.x + calc.width / 2)) < 6, 'the orange pill sits under Calculator');
  await dragBar('Calculator', 'Book');
  check((await selected()) === 'Book', 'drag back to Book');
  await page.getByRole('tab', { name: 'Career' }).click();
  check((await selected()) === 'Career', 'tap still works');
  await page.screenshot({ path: `${out}/seg-learn.png` });

  await page.goto(`${base}/subjects/manage`, { waitUntil: 'networkidle' });
  await dragBar('Ranking', 'Exam dates');
  check((await selected()) === 'Exam dates', 'Manage: drag to Exam dates');
  await dragBar('Exam dates', 'Subjects');
  check((await selected()) === 'Subjects', 'Manage: drag across two options to Subjects');
  await page.screenshot({ path: `${out}/seg-manage.png` });
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
