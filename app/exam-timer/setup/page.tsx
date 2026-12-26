import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabaseServerClient';
import { needsLearnerPlus } from '@/lib/learnerPlusGate';
import ExamTimerSetupClient from '@/components/ExamTimerSetupClient';

export default async function ExamTimerSetupPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  if (await needsLearnerPlus(supabase, user.id)) {
    redirect('/learn?tab=exam');
  }

  const { data: subjects } = await supabase
    .from('subjects')
    .select('id, subject_name')
    .eq('user_id', user.id)
    .is('archived_at', null)
    .order('created_at', { ascending: true });

  return <ExamTimerSetupClient subjects={subjects ?? []} />;
}
