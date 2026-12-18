import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { createSupabaseAdminClient } from '@/lib/supabaseAdminClient';
import { isEnabledLocale, DEFAULT_LOCALE } from '@/config/locales';
import {
  MAX_PER_DAY,
  buildTodoReminderMessage,
  inQuietHours,
  isReminderDue,
  type ReminderTask,
} from '@/lib/push/todoReminders';

export const dynamic = 'force-dynamic';

// Runs every 5 minutes (see supabase/todo-reminders-cron.sql). Sends ONE push per learner per
// run, for open to-dos the learner opted in to ("Remind me"), starting 30 minutes before the
// task's time. Never repeats, never sends in quiet hours, at most 3 tasks a day.
export async function GET(request: Request) {
  const authorization = request.headers.get('authorization');
  const allowed = [process.env.CRON_SECRET, process.env.PUSH_CRON_SECRET].filter(Boolean);
  if (!authorization || !allowed.some((secret) => authorization === `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    return NextResponse.json({ ok: false, error: 'VAPID keys are not configured' }, { status: 500 });
  }
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? 'mailto:ebrahim@empowermint.co.za',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  const supabase = createSupabaseAdminClient();
  const now = new Date();
  const dayNumber = Math.floor(now.getTime() / 86_400_000);
  const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

  // Cheap first cut: tasks dated yesterday..tomorrow (UTC) cover every timezone.
  const { data: candidates, error } = await supabase
    .from('todos')
    .select('id, learner_id, text, due_date, due_time, created_at')
    .eq('remind', true)
    .eq('completed', false)
    .is('reminder_sent_at', null)
    .not('due_time', 'is', null)
    .gte('due_date', day(-1))
    .lte('due_date', day(1));
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const learnerIds = Array.from(new Set((candidates ?? []).map((c) => c.learner_id)));
  if (learnerIds.length === 0) return NextResponse.json({ ok: true, candidates: 0, learners: 0, sent: 0, skipped: 0, failed: 0 });

  const { data: learners } = await supabase
    .from('users')
    .select('id, preferred_language, push_timezone')
    .in('id', learnerIds)
    .eq('push_enabled', true);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const reasons: string[] = [];

  for (const learner of learners ?? []) {
    const mine = (candidates ?? []).filter((c) => c.learner_id === learner.id);
    const due = mine
      .filter((c) => isReminderDue({ dueDate: c.due_date, dueTime: c.due_time!, timeZone: learner.push_timezone, createdAt: c.created_at, now }))
      .sort((a, b) => (a.due_date + a.due_time! < b.due_date + b.due_time! ? -1 : 1));
    if (due.length === 0) continue;

    if (inQuietHours(learner.push_timezone, now)) {
      reasons.push('quiet-hours');
      skipped++;
      continue;
    }

    const { count: recent } = await supabase
      .from('todos')
      .select('id', { count: 'exact', head: true })
      .eq('learner_id', learner.id)
      .gte('reminder_sent_at', new Date(now.getTime() - 86_400_000).toISOString());
    const room = MAX_PER_DAY - (recent ?? 0);
    if (room <= 0) {
      reasons.push('daily-cap');
      skipped++;
      continue;
    }
    const chosen = due.slice(0, room);

    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', learner.id);
    if (!subs?.length) {
      reasons.push('no-device');
      skipped++;
      continue;
    }

    const locale = isEnabledLocale(learner.preferred_language) ? learner.preferred_language : DEFAULT_LOCALE;
    const tasks: ReminderTask[] = chosen.map((c) => ({ text: c.text, time: c.due_time!.slice(0, 5) }));
    const message = await buildTodoReminderMessage({ locale, tasks, dayNumber });

    let delivered = false;
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(message),
          { TTL: 30 * 60 }
        );
        delivered = true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        } else {
          failed++;
        }
      }
    }
    if (delivered) {
      sent++;
      await supabase
        .from('todos')
        .update({ reminder_sent_at: now.toISOString() })
        .in('id', chosen.map((c) => c.id));
      await supabase.from('activity_log').insert({
        learner_id: learner.id,
        event_type: 'todo_reminder_sent',
        metadata: { count: chosen.length },
      });
    }
  }

  return NextResponse.json({ ok: true, candidates: candidates?.length ?? 0, learners: learners?.length ?? 0, sent, skipped, failed, reasons });
}
