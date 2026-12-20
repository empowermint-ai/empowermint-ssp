// Dev-only: the three Home card arrows share one column, and tapping each toggles. Throwaway account (always deleted).
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783993${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
const check = (c, m) => console.log(c ? 'PASS' : 'FAIL', m);
const errors = [];
try {
  for (const dir of ['ltr', 'rtl']) {
    const ctx = await newContext(browser, { base, scheme: 'light' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await login(page, base, acct);
    await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
    if (dir === 'rtl') { await page.evaluate(() => { document.documentElement.dir = 'rtl'; }); await page.waitForTimeout(200); }
    const names = ['todo-heading', 'plan-heading', 'progress-heading'];
    const boxes = [];
    for (const id of names) {
      const btn = page.locator(`button[aria-labelledby="${id}"]`);
      const b = await btn.boundingBox();
      const card = await page.locator(`#${id}`).evaluateHandle((el) => el.closest('section')).then((h) => h.asElement().boundingBox());
      boxes.push({ id, cx: b.x + b.width / 2, topInCard: b.y - card.y, right: card.x + card.width - (b.x + b.width) });
    }
    console.log(dir, boxes.map((b) => `${b.id.split('-')[0]}: cx=${b.cx.toFixed(1)} top=${b.topInCard.toFixed(1)}`).join(' | '));
    check(boxes.every((b) => Math.abs(b.cx - boxes[0].cx) < 0.6), `${dir}: all three arrows are in the same column`);
    check(boxes.every((b) => Math.abs(b.topInCard - boxes[0].topInCard) < 0.6), `${dir}: all three arrows are on the same line of their card`);
    if (dir === 'ltr') {
      await page.screenshot({ path: `${out}/chevrons.png`, clip: { x: 0, y: 100, width: 390, height: 600 } });
      for (const id of names) {
        const btn = page.locator(`button[aria-labelledby="${id}"]`);
        await btn.click();
        check((await btn.getAttribute('aria-expanded')) === 'true', `tapping the ${id.split('-')[0]} arrow opens it`);
      }
    }
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { console.log('page errors:', errors.length ? errors : 'none'); await db.deleteUser(acct.id); await browser.close(); }
