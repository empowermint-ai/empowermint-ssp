import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import ProfileClient from '@/components/profile/ProfileClient';
import BottomNav from '@/components/BottomNav';
import { NAV_HEIGHT } from '@/lib/layout';
import { dateWords, toBirthday } from '@/lib/birthday';
import { getIntlTag } from '@/lib/i18n/intlServer';
import { payfastConfig } from '@/lib/payfast/config';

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

  // Separate query on purpose: avatar_path only exists once the profile-photo migration has
  // been run, and a missing column must not take the whole screen down.
  const { data: photoRow, error: photoError } = await supabase
    .from('users')
    .select('avatar_path')
    .eq('id', user.id)
    .maybeSingle();
  const avatarPath = photoError ? null : ((photoRow as { avatar_path?: string | null } | null)?.avatar_path ?? null);
  const avatarUrl = avatarPath
    ? ((await supabase.storage.from('avatars').createSignedUrl(avatarPath, 3600)).data?.signedUrl ?? null)
    : null;

  // Also its own query, for the same reason: no columns yet means no Birthday or City rows.
  const { data: birthdayRow, error: birthdayError } = await supabase
    .from('users')
    .select('birth_day, birth_month, city')
    .eq('id', user.id)
    .maybeSingle();

  // Learner Plus can only be bought where PayFast is set up (see lib/payfast/config.ts).
  const learnerPlus = payfastConfig()
    ? {
        initial: (
          await supabase.from('subscriptions').select('status, plan, next_billing_date').eq('learner_id', user.id).maybeSingle()
        ).data,
        words: dateWords(await getIntlTag()),
      }
    : null;

  return (
    <main
      className="min-h-dvh flex flex-col px-[22px] pt-[38px] bg-bg"
      style={{ paddingBottom: `calc(${NAV_HEIGHT}px + 18px + env(safe-area-inset-bottom))` }}
    >
      <ProfileClient
        userId={user.id}
        name={profile?.username ?? ''}
        grade={profile?.grade ?? null}
        avatarPath={avatarPath}
        avatarUrl={avatarUrl}
        birthdayAvailable={!birthdayError}
        birthday={toBirthday(birthdayRow?.birth_day, birthdayRow?.birth_month)}
        city={birthdayRow?.city ?? null}
        renderedAt={Date.now()}
        dateWords={dateWords(await getIntlTag())}
        learnerPlus={learnerPlus}
      />
      <BottomNav />
    </main>
  );
}
