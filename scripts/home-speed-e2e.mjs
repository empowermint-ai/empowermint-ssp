// Dev-only: how fast Home shows its content, and what the browser asks the network for. Throwaway account (always deleted).
// Run against a production build (next start). Simulates a slow phone connection far from the server.
import fs from 'node:fs';
import { admin, launch, login, newContext } from './i18n/qa-lib.mjs';
const [base, out] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const db = admin(env);
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
const browser = await launch();
const acct = await db.createUser({ mobile: `+2783991${Math.floor(1000 + Math.random() * 8999)}`, username: 'Tester', withData: true });
try {
  const today = new Date().toISOString().slice(0, 10);
  await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/todos`, { method: 'POST', headers: H, body: JSON.stringify([
    { learner_id: acct.id, text: 'Buy a calculator', due_date: today, due_time: null, remind: false },
    { learner_id: acct.id, text: 'Hand in form', due_date: today, due_time: null, remind: false },
  ]) });
  const ctx = await newContext(browser, { base, scheme: 'light' });
  const page = await ctx.newPage();
  await login(page, base, acct);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 180, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (0.75 * 1024 * 1024) / 8 });
  const results = [];
  for (let i = 0; i < Number(process.env.RUNS || 3); i++) {
    const reqs = [];
    const t0 = Date.now();
    const onReq = (r) => { const u = r.url(); if (/supabase\.co|\/api\//.test(u)) reqs.push({ u: u.replace(/\?.*/, '').replace(/^https?:\/\/[^/]+/, (m) => (m.includes('supabase') ? 'supabase' : '')), at: Date.now() - t0 }); };
    page.on('request', onReq);
    await page.goto(`${base}/dashboard`, { waitUntil: 'commit' });
    await page.getByText(/things left|Nothing on your list yet|All clear/).first().waitFor({ timeout: 30000 });
    const contentAt = Date.now() - t0;
    await page.waitForTimeout(2500);
    page.off('request', onReq);
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { ttfb: Math.round(n.responseStart), dcl: Math.round(n.domContentLoadedEventEnd) }; });
    results.push({ contentAt, ...nav, calls: reqs });
  }
  for (const [i, r] of results.entries()) {
    console.log(`run ${i + 1}: TTFB ${r.ttfb} ms | page ready ${r.dcl} ms | to-do list visible ${r.contentAt} ms | network calls after load: ${r.calls.length}`);
    if (i === results.length - 1) console.log(r.calls.map((c) => `   ${c.at}ms ${c.u}`).join('\n'));
  }
  const med = (k) => results.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(results.length / 2)];
  console.log(`MEDIAN: TTFB ${med('ttfb')} ms | list visible ${med('contentAt')} ms`);
} catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
finally { await db.deleteUser(acct.id); await browser.close(); }
