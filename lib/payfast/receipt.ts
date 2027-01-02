import 'server-only';

/** Emails the payer a receipt. A failure is logged and never undoes the payment. */
export async function sendReceipt(params: Record<string, string>): Promise<void> {
  const to = params.custom_str2;
  if (!to || !process.env.RESEND_API_KEY) return;
  const year = params.custom_str3 === 'year';
  const date = new Intl.DateTimeFormat('en-ZA', { timeZone: 'Africa/Johannesburg', dateStyle: 'long' }).format(new Date());
  const reference = (params.pf_payment_id ?? '').replace(/[^\w-]/g, '');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'empowermint <no-reply@empowermint.co.za>',
      to,
      subject: 'Your Learner Plus receipt',
      html: `
        <p>Thank you. Your payment for empowermint Learner Plus was received.</p>
        <p><strong>Amount:</strong> R${Number(params.amount_gross).toFixed(2)}<br>
        <strong>Plan:</strong> ${year ? 'One year, paid once' : 'Monthly, renews until cancelled'}<br>
        <strong>Date:</strong> ${date}<br>
        <strong>Reference:</strong> ${reference}</p>
        ${year ? '' : '<p>You can cancel any time under Profile, in Your plan.</p>'}
      `,
    }),
  }).catch(() => null);
  if (!response?.ok) console.warn(`[payfast receipt] not sent (${response?.status ?? 'network'})`);
}
