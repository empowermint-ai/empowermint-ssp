import { NextResponse } from 'next/server';
import { payfastConfig } from '@/lib/payfast/config';
import { makePayLink } from '@/lib/payfast/link';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A link the signed-in learner can send to whoever is paying. */
export async function POST(request: Request) {
  const config = payfastConfig();
  if (!config) return new NextResponse(null, { status: 404 });

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const url = new URL(`/pay/${makePayLink(user.id, config.passphrase)}`, request.url);
  return NextResponse.json({ url: url.toString() });
}
