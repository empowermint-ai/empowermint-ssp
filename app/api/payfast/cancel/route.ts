import { NextResponse } from 'next/server';
import { payfastConfig } from '@/lib/payfast/config';
import { apiSignature } from '@/lib/payfast/signature';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** PayFast wants South African time with its offset, to the second. */
function payfastTimestamp(now: Date): string {
  return new Date(now.getTime() + 2 * 3600_000).toISOString().slice(0, 19) + '+02:00';
}

// Asks PayFast to stop billing the signed-in learner. It deliberately writes nothing: the row
// changes only when PayFast's own notification arrives.
export async function POST() {
  const config = payfastConfig();
  if (!config) return new NextResponse(null, { status: 404 });

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const { data: row } = await supabase
    .from('subscriptions')
    .select('status, payfast_token')
    .eq('learner_id', user.id)
    .maybeSingle();
  if (row?.status !== 'active' || !row.payfast_token) return new NextResponse(null, { status: 409 });

  const headers = {
    'merchant-id': config.merchantId,
    version: 'v1',
    timestamp: payfastTimestamp(new Date()),
  };
  const response = await fetch(
    // Only the sandbox is supported (see payfastConfig), hence testing=true.
    `https://api.payfast.co.za/subscriptions/${encodeURIComponent(row.payfast_token)}/cancel?testing=true`,
    {
      method: 'PUT',
      headers: { ...headers, signature: apiSignature(headers, config.passphrase) },
      cache: 'no-store',
    }
  );
  const result = await response.json().catch(() => null);

  if (!response.ok || result?.data?.response !== true) {
    console.warn(`[payfast cancel] refused: ${response.status} ${result?.data?.message ?? ''}`);
    return new NextResponse(null, { status: 502 });
  }
  return NextResponse.json({ requested: true });
}
