import { makePayLink, readPayLink } from '@/lib/payfast/link';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiSignature,
  formSignature,
  itnParamString,
  pfEncode,
  validItnSignature,
  type Fields,
} from '@/lib/payfast/signature';
import { decideItn, oneMonthLater } from '@/lib/payfast/itn';
import { hasLearnerPlus } from '@/lib/learnerPlus';

vi.mock('server-only', () => ({}));

// A stand-in for the one table the webhook touches.
const db = vi.hoisted(() => ({ row: null as null | Record<string, unknown>, writes: [] as unknown[] }));
vi.mock('@/lib/supabaseAdminClient', () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row, error: null }) }) }),
      upsert: async (values: unknown) => (db.writes.push({ upsert: values }), { error: null }),
      update: (values: unknown) => ({
        eq: (column: string, token: string) => ({
          neq: async () => (db.writes.push({ update: values, [column]: token }), { error: null }),
        }),
      }),
    }),
  }),
}));

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const LEARNER = '11111111-2222-3333-4444-555555555555';
const PASS = 'test pass';
const PAYFAST_IP = '197.97.145.150';

describe('PayFast signatures', () => {
  it('encodes like PHP urlencode', () => {
    expect(pfEncode("a b+c!'()*~-_.@:/")).toBe('a+b%2Bc%21%27%28%29%2A%7E-_.%40%3A%2F');
  });

  it('signs the form in the given order, without blanks, passphrase last', () => {
    const fields: Fields = [['merchant_id', '1'], ['name_first', ''], ['amount', ' 50.00 ']];
    expect(formSignature(fields, PASS)).toBe(md5('merchant_id=1&amount=50.00&passphrase=test+pass'));
  });

  it('signs API calls alphabetically, passphrase included', () => {
    expect(apiSignature({ version: 'v1', 'merchant-id': '1', timestamp: 't' }, PASS)).toBe(
      md5('merchant-id=1&passphrase=test+pass&timestamp=t&version=v1')
    );
  });

  it('keeps blank ITN fields, stops at the signature, and spots tampering', () => {
    const fields: Fields = [['amount_gross', '50.00'], ['custom_str2', '']];
    expect(itnParamString([...fields, ['signature', 'x']])).toBe('amount_gross=50.00&custom_str2=');
    const signature = md5('amount_gross=50.00&custom_str2=&passphrase=test+pass');
    expect(validItnSignature([...fields, ['signature', signature]], PASS)).toBe(true);
    expect(validItnSignature([['amount_gross', '5.00'], fields[1], ['signature', signature]], PASS)).toBe(false);
    expect(validItnSignature(fields, PASS)).toBe(false);
  });
});

describe('what a notification does', () => {
  const now = new Date('2026-12-26T10:00:00Z');
  const complete = { payment_status: 'COMPLETE', token: 'tok-1', custom_str1: LEARNER };

  it('dates the next payment a month on, in South African time, inside the month', () => {
    expect(oneMonthLater(now)).toBe('2027-01-26');
    expect(oneMonthLater(new Date('2027-01-31T10:00:00Z'))).toBe('2027-02-28');
    expect(oneMonthLater(new Date('2026-12-31T23:00:00Z'))).toBe('2027-02-01');
  });

  it('activates a new subscription', () => {
    expect(decideItn(complete, null, 'learner_plus', now)).toEqual({
      type: 'activate',
      values: {
        learner_id: LEARNER,
        status: 'active',
        plan: 'learner_plus',
        payfast_token: 'tok-1',
        started_at: now.toISOString(),
        next_billing_date: '2027-01-26',
        cancelled_at: null,
      },
    });
  });

  it('keeps the start date on a monthly renewal', () => {
    const row = { status: 'active' as const, payfast_token: 'tok-1', started_at: '2026-11-26T10:00:00Z', next_billing_date: '2026-12-26' };
    expect(decideItn(complete, row, 'learner_plus', now)).toMatchObject({ values: { started_at: row.started_at } });
  });

  it('never revives a cancelled token, but accepts a new one', () => {
    const row = { status: 'cancelled' as const, payfast_token: 'tok-1', started_at: null, next_billing_date: null };
    expect(decideItn(complete, row, 'learner_plus', now).type).toBe('ignore');
    expect(decideItn({ ...complete, token: 'tok-2' }, row, 'learner_plus', now).type).toBe('activate');
  });

  it('carries the paid months over when someone subscribes again', () => {
    // Paid for two months, left, and comes back much later.
    const row = { status: 'cancelled' as const, payfast_token: 'tok-1', started_at: '2026-03-10T10:00:00Z', next_billing_date: '2026-05-10' };
    expect(decideItn({ ...complete, token: 'tok-2' }, row, 'learner_plus', now)).toMatchObject({
      values: { started_at: '2026-10-26T10:00:00.000Z' },
    });
  });

  it('cancels by token and ignores anything else', () => {
    expect(decideItn({ payment_status: 'CANCELLED', token: 'tok-1' }, null, 'p', now)).toMatchObject({
      type: 'cancel',
      token: 'tok-1',
    });
    expect(decideItn({ ...complete, payment_status: 'PENDING' }, null, 'p', now).type).toBe('ignore');
    expect(decideItn({ ...complete, token: '' }, null, 'p', now).type).toBe('ignore');
    expect(decideItn({ ...complete, custom_str1: 'nobody' }, null, 'p', now).type).toBe('ignore');
  });
});

describe('who has Learner Plus', () => {
  const paidTo = (status: 'active' | 'cancelled' | 'past_due') => ({ status, next_billing_date: '2027-01-26' });

  it('keeps a cancelled learner in until the paid month ends, South African time', () => {
    expect(hasLearnerPlus(paidTo('cancelled'), new Date('2027-01-25T21:59:00Z'))).toBe(true);
    expect(hasLearnerPlus(paidTo('cancelled'), new Date('2027-01-25T22:00:00Z'))).toBe(false);
  });

  it('lets active learners in and nobody else', () => {
    expect(hasLearnerPlus(paidTo('active'), new Date('2027-03-01T00:00:00Z'))).toBe(true);
    expect(hasLearnerPlus(paidTo('past_due'), new Date('2026-12-27T00:00:00Z'))).toBe(false);
    expect(hasLearnerPlus({ status: 'cancelled', next_billing_date: null })).toBe(false);
    expect(hasLearnerPlus(null)).toBe(false);
  });
});

describe('the webhook', () => {
  let confirm = 'VALID';
  let listedAs = 'CANCELLED';

  beforeEach(() => {
    db.row = null;
    db.writes = [];
    confirm = 'VALID';
    listedAs = 'CANCELLED';
    vi.stubEnv('PAYFAST_MERCHANT_ID', '10000100');
    vi.stubEnv('PAYFAST_MERCHANT_KEY', 'key');
    vi.stubEnv('PAYFAST_PASSPHRASE', PASS);
    vi.stubEnv('PAYFAST_SANDBOX_URL', 'https://sandbox.payfast.co.za/eng/process');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/subscriptions/')
          ? Response.json({ data: { response: { status_text: listedAs } } })
          : new Response(confirm)
      )
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  async function notify(overrides: Record<string, string> = {}, ip = PAYFAST_IP, passphrase = PASS) {
    const { POST } = await import('@/app/api/payfast/itn/route');
    const fields = Object.entries({
      m_payment_id: 'x',
      pf_payment_id: '1',
      payment_status: 'COMPLETE',
      amount_gross: '50.00',
      custom_str1: LEARNER,
      custom_str2: '',
      merchant_id: '10000100',
      token: 'tok-1',
      ...overrides,
    }) as Fields;
    fields.push(['signature', md5(`${itnParamString(fields)}&passphrase=${pfEncode(passphrase)}`)]);
    const request = new Request('https://example.test/api/payfast/itn', {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: new URLSearchParams(fields).toString(),
    });
    return (await POST(request)).status;
  }

  it('activates on a genuine complete notification', async () => {
    expect(await notify()).toBe(200);
    expect(db.writes).toMatchObject([{ upsert: { learner_id: LEARNER, status: 'active', payfast_token: 'tok-1' } }]);
  });

  it('cancels on a genuine cancellation, even though the validate address will not vouch for it', async () => {
    confirm = 'INVALID';
    expect(await notify({ payment_status: 'CANCELLED' })).toBe(200);
    expect(db.writes).toMatchObject([{ update: { status: 'cancelled' }, payfast_token: 'tok-1' }]);
  });

  it.each([
    ['a wrong passphrase', () => notify({}, PAYFAST_IP, 'guess')],
    ['another merchant', () => notify({ merchant_id: '999' })],
    ['a stranger’s address', () => notify({}, '8.8.8.8')],
    ['the wrong amount', () => notify({ amount_gross: '5.00' })],
    ['no confirmation from PayFast', () => ((confirm = 'INVALID'), notify())],
  ])('writes nothing for %s', async (_, send) => {
    expect(await send()).toBe(400);
    expect(db.writes).toEqual([]);
  });

  it('keeps the subscription if PayFast still lists it as running', async () => {
    listedAs = 'ACTIVE';
    expect(await notify({ payment_status: 'CANCELLED' })).toBe(400);
    expect(db.writes).toEqual([]);
  }, 10_000);

  it('does not exist on the live site', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(await notify()).toBe(404);
    expect(db.writes).toEqual([]);
  });
});

describe('paying for a year', () => {
  const learner = '11111111-1111-4111-8111-111111111111';
  const now = new Date('2027-01-31T10:00:00Z');
  const notice = { payment_status: 'COMPLETE', custom_str1: learner, custom_str3: 'year', pf_payment_id: '77' };

  it('opens a year that does not renew, once', () => {
    const action = decideItn(notice, null, 'learner_plus', now);
    expect(action).toMatchObject({
      type: 'activate',
      values: { status: 'cancelled', plan: 'learner_plus_year', next_billing_date: '2028-01-31' },
    });
    const row = { status: 'cancelled' as const, payfast_token: 'once:77', started_at: now.toISOString(), next_billing_date: '2028-01-31' };
    expect(decideItn(notice, row, 'learner_plus', now).type).toBe('ignore');
  });

  it('never replaces a running monthly subscription', () => {
    const row = { status: 'active' as const, payfast_token: 'abc', started_at: now.toISOString(), next_billing_date: '2027-02-28' };
    expect(decideItn(notice, row, 'learner_plus', now).type).toBe('ignore');
  });
});

describe('the link a parent pays with', () => {
  it('names the learner until it expires and cannot be altered', () => {
    const link = makePayLink('abc', 'secret', 0);
    expect(readPayLink(link, 'secret', 1000)).toBe('abc');
    expect(readPayLink(link.replace('abc', 'abd'), 'secret', 1000)).toBeNull();
    expect(readPayLink(link, 'other', 1000)).toBeNull();
    expect(readPayLink(link, 'secret', 15 * 86_400_000)).toBeNull();
  });
});
