import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// The id of the version that is live right now. Open apps compare it with the one they loaded.
export function GET() {
  return NextResponse.json({ build: process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev' }, { headers: { 'Cache-Control': 'no-store' } });
}
