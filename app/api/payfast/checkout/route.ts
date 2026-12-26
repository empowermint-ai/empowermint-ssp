import { NextResponse } from 'next/server';
import { getLocale, getTranslations } from 'next-intl/server';
import { hasLearnerPlus } from '@/lib/learnerPlus';
import { PRICE, payfastConfig } from '@/lib/payfast/config';
import { formSignature, type Fields } from '@/lib/payfast/signature';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Builds a signed R50-a-month request for the signed-in learner and hands the browser over to
// PayFast's payment page. PayFast only accepts a form POST, hence the self-submitting page.
// Nothing personal is sent: the learner is identified by their account id alone.
export async function POST(request: Request) {
  const config = payfastConfig();
  if (!config) return new NextResponse(null, { status: 404 });

  const origin = new URL(request.url).origin;
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', origin), 303);

  const { data: existing } = await supabase
    .from('subscriptions')
    .select('status, next_billing_date')
    .eq('learner_id', user.id)
    .maybeSingle();
  // Never charge someone who is already subscribed, or whose paid month has not run out.
  if (hasLearnerPlus(existing)) return NextResponse.redirect(new URL('/subjects/manage', origin), 303);

  // PayFast signs the fields in this order; keep it.
  const fields: Fields = [
    ['merchant_id', config.merchantId],
    ['merchant_key', config.merchantKey],
    ['return_url', `${origin}/subscribe/success`],
    ['cancel_url', `${origin}/subjects/manage`],
    // PAYFAST_NOTIFY_URL is for testing where PayFast cannot reach this address itself.
    ['notify_url', process.env.PAYFAST_NOTIFY_URL || `${origin}/api/payfast/itn`],
    ['m_payment_id', `${user.id}-${Date.now()}`],
    ['amount', PRICE],
    ['item_name', 'empowermint Learner Plus'],
    ['custom_str1', user.id],
    ['subscription_type', '1'],
    ['recurring_amount', PRICE],
    ['frequency', '3'], // monthly
    ['cycles', '0'], // until cancelled
  ];
  fields.push(['signature', formSignature(fields, config.passphrase)]);

  const t = await getTranslations('learnerPlus');
  const inputs = fields
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value.trim())}">`)
    .join('');
  const html = `<!doctype html><html lang="${await getLocale()}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>PayFast</title></head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 24px">
<form id="payfast" method="post" action="${escapeHtml(config.processUrl)}">${inputs}
<p>${escapeHtml(t('redirecting'))}</p><button type="submit">${escapeHtml(t('continue'))}</button></form>
<script>document.getElementById('payfast').submit()</script></body></html>`;

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
