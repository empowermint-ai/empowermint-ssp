import { NextResponse } from 'next/server';
import { isCancelledAtPayfast } from '@/lib/payfast/api';
import { PLAN, PRICE, YEAR_PRICE, payfastConfig } from '@/lib/payfast/config';
import { decideItn } from '@/lib/payfast/itn';
import { sendReceipt } from '@/lib/payfast/receipt';
import { isPayfastAddress } from '@/lib/payfast/source';
import { itnParamString, validItnSignature, type Fields } from '@/lib/payfast/signature';
import { createSupabaseAdminClient } from '@/lib/supabaseAdminClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PayFast's payment notification. This is the only code that writes `subscriptions`.
// It takes nothing on trust: signature, merchant, sender address, amount and a call back to
// PayFast all have to agree first. Never log the body, it carries the buyer's name and email.
export async function POST(request: Request) {
  const config = payfastConfig();
  if (!config) return new NextResponse(null, { status: 404 });

  const fields: Fields = Array.from(new URLSearchParams(await request.text()).entries());
  const params = Object.fromEntries(fields);
  const reject = (reason: string) => {
    console.warn(`[payfast itn] rejected: ${reason} (pf_payment_id ${params.pf_payment_id ?? 'none'})`);
    return new NextResponse(null, { status: 400 });
  };

  if (!validItnSignature(fields, config.passphrase)) return reject('bad signature');
  if (params.merchant_id !== config.merchantId) return reject('wrong merchant');

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  if (!(await isPayfastAddress(ip))) return reject(`sender ${ip || 'unknown'} is not PayFast`);

  const price = params.custom_str3 === 'year' && !params.token ? YEAR_PRICE : PRICE;
  if (params.payment_status === 'COMPLETE' && Math.abs(Number(params.amount_gross) - Number(price)) > 0.01) {
    return reject(`amount ${params.amount_gross}`);
  }

  // Second opinion from PayFast itself. Its validate address confirms payments but not
  // cancellations, so for those ask the subscriptions API what state the subscription is in.
  if (params.payment_status === 'CANCELLED') {
    if (!params.token || !(await isCancelledAtPayfast(config, params.token))) {
      return reject('PayFast does not list it as cancelled');
    }
  } else {
    const confirmation = await fetch(config.validateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: itnParamString(fields),
      cache: 'no-store',
    });
    if (!(await confirmation.text()).trim().startsWith('VALID')) return reject('PayFast did not confirm it');
  }

  const admin = createSupabaseAdminClient();
  const { data: existing, error: readError } = await admin
    .from('subscriptions')
    .select('status, payfast_token, started_at, next_billing_date')
    .eq('learner_id', params.custom_str1 || '00000000-0000-0000-0000-000000000000')
    .maybeSingle();
  if (readError && params.payment_status === 'COMPLETE') {
    console.error('[payfast itn] could not read the subscription', readError.message);
    return new NextResponse(null, { status: 500 });
  }

  const action = decideItn(params, existing ?? null, PLAN, new Date());

  if (action.type === 'ignore') {
    console.warn(`[payfast itn] ignored: ${action.reason} (pf_payment_id ${params.pf_payment_id ?? 'none'})`);
    return new NextResponse(null, { status: 200 });
  }

  const { error } =
    action.type === 'activate'
      ? await admin.from('subscriptions').upsert(action.values, { onConflict: 'learner_id' })
      : // Matched on the token, so a notice about an old subscription cannot end a newer one.
        await admin
          .from('subscriptions')
          .update({ status: 'cancelled', cancelled_at: action.cancelledAt })
          .eq('payfast_token', action.token)
          .neq('status', 'cancelled');

  if (error) {
    console.error(`[payfast itn] could not ${action.type}`, error.message);
    return new NextResponse(null, { status: 500 });
  }

  if (action.type === 'activate') await sendReceipt(params);

  console.log(`[payfast itn] ${action.type} done (pf_payment_id ${params.pf_payment_id ?? 'none'})`);
  return new NextResponse(null, { status: 200 });
}
