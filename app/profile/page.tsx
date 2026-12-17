import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import ProfileClient from '@/components/profile/ProfileClient';
import BottomNav from '@/components/BottomNav';
import { NAV_HEIGHT } from '@/lib/layout';

export default async function ProfilePage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('users')
    .select('username, grade')
    .eq('id', user.id)
    .maybeSingle();

  return (
    <main
      className="min-h-dvh flex flex-col px-[22px] pt-[38px] bg-bg"
      style={{ paddingBottom: `calc(${NAV_HEIGHT}px + 18px + env(safe-area-inset-bottom))` }}
    >
      <ProfileClient name={profile?.username ?? ''} grade={profile?.grade ?? null} />
      <BottomNav />
    </main>
  );
}
