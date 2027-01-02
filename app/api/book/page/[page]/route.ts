import { NextResponse } from 'next/server';
import { chapterOfPage, isOpen } from '@/lib/book/chapters';
import { unlockedChapters } from '@/lib/book/release';
import { watermark } from '@/lib/book/watermark';
import { createSupabaseAdminClient } from '@/lib/supabaseAdminClient';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const refuse = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

// One page of the book, watermarked for the learner asking. Access is checked on every page.
export async function GET(request: Request, { params }: { params: { page: string } }) {
  // Only the reader sends this, so typing the address into the browser shows nothing.
  if (request.headers.get('x-book-reader') !== '1') return refuse(404);

  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return refuse(401);

  const page = Number(params.page);
  const [chapters, subscription, profile] = await Promise.all([
    supabase.from('book_chapters').select('id, title, order, is_free, content_ref'),
    supabase
      .from('subscriptions')
      .select('status, started_at, next_billing_date')
      .eq('learner_id', user.id)
      .maybeSingle(),
    supabase.from('users').select('username, mobile_number').eq('id', user.id).maybeSingle(),
  ]);

  const chapter = chapterOfPage(chapters.data ?? [], page);
  if (!chapter) return refuse(chapters.error ? 500 : 404);
  // Nothing goes out that cannot be traced.
  if (!profile.data) return refuse(403);
  // An unreadable subscription counts as none; the free chapter still opens.
  if (!isOpen(chapter, unlockedChapters(subscription.data))) return refuse(subscription.error ? 500 : 403);

  const store = createSupabaseAdminClient().storage.from('book-pages');
  const name = String(page).padStart(3, '0');
  const [image, lines] = await Promise.all([store.download(`${name}.jpg`), store.download(`${name}.json`)]);
  if (!image.data) return refuse(500);

  const when = new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'Africa/Johannesburg',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());
  const marked = await watermark(
    Buffer.from(await image.data.arrayBuffer()),
    `${profile.data.username} · ${profile.data.mobile_number} · ${when}`
  );

  return new NextResponse(new Uint8Array(marked), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline',
      'X-Page-Lines': lines.data ? await lines.data.text() : '[]',
    },
  });
}
