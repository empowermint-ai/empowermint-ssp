import { NextResponse } from 'next/server';
import { getLocale, getTranslations } from 'next-intl/server';
import { hasLearnerPlus } from '@/lib/learnerPlus';
import { PRICE, YEAR_PRICE, payfastConfig } from '@/lib/payfast/config';
import { readPayLink } from '@/lib/payfast/link';
import { formSignature, type Fields } from '@/lib/payfast/signature';
import { createSupabaseAdminClient } from '@/lib/supabaseAdminClient';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Builds a signed payment request and hands the browser over to PayFast's payment page, which
// PayFast only accepts as a form POST. The card is typed there; we never see it. The payer is
// either the signed-in learner or someone holding the signed link the learner sent them.
export async function POST(request: Request) {
  const config = payfastConfig();
  if (!config) return new NextResponse(null, { status: 404 });

  const origin = new URL(request.url).origin;
  const form = await request.formData();
  const year = form.get('plan') === 'year';
  const email = String(form.get('email') ?? '').trim();
  const link = String(form.get('link') ?? '');
  const back = link ? `/pay/${encodeURIComponent(link)}` : '/upgrade';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.redirect(new URL(back, origin), 303);

  let learnerId: string;
  let supabase: Pick<ReturnType<typeof createSupabaseServerClient>, 'from'>;
  if (link) {
    const named = readPayLink(link, config.passphrase);
    if (!named) return NextResponse.redirect(new URL(back, origin), 303);
    learnerId = named;
    supabase = createSupabaseAdminClient();
  } else {
    const client = createSupabaseServerClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return NextResponse.redirect(new URL('/login', origin), 303);
    learnerId = user.id;
    supabase = client;
  }

  const { data: existing } = await supabase
    .from('subscriptions')
    .select('status, next_billing_date')
    .eq('learner_id', learnerId)
    .maybeSingle();
  // Never charge someone who is already subscribed, or whose paid time has not run out.
  if (hasLearnerPlus(existing)) return NextResponse.redirect(new URL(link ? back : '/profile', origin), 303);

  // PayFast signs the fields in this order; keep it.
  const fields: Fields = [
    ['merchant_id', config.merchantId],
    ['merchant_key', config.merchantKey],
    ['return_url', `${origin}${link ? '/pay/thanks' : '/subscribe/success'}`],
    ['cancel_url', `${origin}${back}`],
    // PAYFAST_NOTIFY_URL is for testing where PayFast cannot reach this address itself.
    ['notify_url', process.env.PAYFAST_NOTIFY_URL || `${origin}/api/payfast/itn`],
    ['email_address', email],
    ['m_payment_id', `${learnerId}-${Date.now()}`],
    ['amount', year ? YEAR_PRICE : PRICE],
    ['item_name', year ? 'empowermint Learner Plus (1 year)' : 'empowermint Learner Plus'],
    ['custom_str1', learnerId],
    ['custom_str2', email], // where the receipt goes
    ['custom_str3', year ? 'year' : 'month'],
  ];
  if (!year) {
    fields.push(
      ['subscription_type', '1'],
      ['recurring_amount', PRICE],
      ['frequency', '3'], // monthly
      ['cycles', '0'] // until cancelled
    );
  }
  fields.push(['signature', formSignature(fields, config.passphrase)]);

  const t = await getTranslations('learnerPlus');
  const inputs = fields
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value.trim())}">`)
    .join('');
  const html = `<!doctype html><html lang="${await getLocale()}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>PayFast</title></head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 24px">
<img src="/brand/logo-em-power-black.png" alt="empower" width="96" style="margin-bottom:24px;height:auto">
<form id="payfast" method="post" action="${escapeHtml(config.processUrl)}">${inputs}
<p>${escapeHtml(t('redirecting'))}</p><button type="submit">${escapeHtml(t('continue'))}</button></form>
<script>document.getElementById('payfast').submit()</script></body></html>`;

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
