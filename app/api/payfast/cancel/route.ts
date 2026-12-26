import { NextResponse } from 'next/server';
import { callSubscription } from '@/lib/payfast/api';
import { payfastConfig } from '@/lib/payfast/config';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

  const { ok, status, data } = await callSubscription(config, row.payfast_token, 'cancel');

  if (!ok || data?.response !== true) {
    console.warn(`[payfast cancel] refused: ${status} ${data?.message ?? ''}`);
    return new NextResponse(null, { status: 502 });
  }
  return NextResponse.json({ requested: true });
}
