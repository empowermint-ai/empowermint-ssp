import { NextResponse } from 'next/server';
import webpush from 'web-push';
import { createSupabaseAdminClient } from '@/lib/supabaseAdminClient';
import { isEnabledLocale, DEFAULT_LOCALE } from '@/config/locales';
import {
  MAX_PER_DAY,
  buildTodoReminderMessage,
  inQuietHours,
  isReminderDue,
  subjectLabelFor,
  type ReminderTask,
} from '@/lib/push/todoReminders';

export const dynamic = 'force-dynamic';

// Runs every 5 minutes (see supabase/todo-reminders-cron.sql). Sends ONE push per learner per
// run, for open to-dos and study sessions the learner opted in to ("Remind me"), starting the
// learner's chosen lead time (10, 30 or 60 minutes, default 30) before the time. Never repeats, never sends in quiet hours, at most 3 tasks a day.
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

  // Study sessions the learner gave a time and asked to be reminded about.
  const { data: sessionCandidates, error: sessionError } = await supabase
    .from('daily_plans')
    .select('id, user_id, plan_date, suggested_start_time, remind_set_at, subjects(subject_name)')
    .eq('remind', true)
    .eq('completed', false)
    .is('reminder_sent_at', null)
    .not('suggested_start_time', 'is', null)
    .gte('plan_date', day(-1))
    .lte('plan_date', day(1));
  if (sessionError) return NextResponse.json({ ok: false, error: sessionError.message }, { status: 500 });

  const learnerIds = Array.from(
    new Set([...(candidates ?? []).map((c) => c.learner_id), ...(sessionCandidates ?? []).map((c) => c.user_id)])
  );
  if (learnerIds.length === 0) return NextResponse.json({ ok: true, candidates: 0, learners: 0, sent: 0, skipped: 0, failed: 0 });

  const { data: learners } = await supabase
    .from('users')
    .select('id, preferred_language, push_timezone, reminder_lead_minutes')
    .in('id', learnerIds)
    .eq('push_enabled', true);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const reasons: string[] = [];

  for (const learner of learners ?? []) {
    const lead = learner.reminder_lead_minutes ?? 30;
    const locale = isEnabledLocale(learner.preferred_language) ? learner.preferred_language : DEFAULT_LOCALE;

    type Item = { kind: 'todo' | 'session'; id: string; text: string; sort: string; time: string };
    const items: Item[] = [];
    for (const c of (candidates ?? []).filter((x) => x.learner_id === learner.id)) {
      if (isReminderDue({ dueDate: c.due_date, dueTime: c.due_time!, timeZone: learner.push_timezone, createdAt: c.created_at, now, leadMinutes: lead })) {
        items.push({ kind: 'todo', id: c.id, text: c.text, sort: c.due_date + c.due_time!, time: c.due_time!.slice(0, 5) });
      }
    }
    for (const c of (sessionCandidates ?? []).filter((x) => x.user_id === learner.id)) {
      if (
        isReminderDue({
          dueDate: c.plan_date,
          dueTime: c.suggested_start_time!,
          timeZone: learner.push_timezone,
          createdAt: c.remind_set_at ?? '1970-01-01T00:00:00Z',
          now,
          leadMinutes: lead,
        })
      ) {
        const subject = Array.isArray(c.subjects) ? c.subjects[0] : c.subjects;
        items.push({
          kind: 'session',
          id: c.id,
          text: await subjectLabelFor(locale, subject?.subject_name ?? ''),
          sort: c.plan_date + c.suggested_start_time!,
          time: c.suggested_start_time!.slice(0, 5),
        });
      }
    }
    items.sort((a, b) => (a.sort < b.sort ? -1 : 1));
    if (items.length === 0) continue;

    if (inQuietHours(learner.push_timezone, now)) {
      reasons.push('quiet-hours');
      skipped++;
      continue;
    }

    const since = new Date(now.getTime() - 86_400_000).toISOString();
    const [{ count: recentTodos }, { count: recentSessions }] = await Promise.all([
      supabase.from('todos').select('id', { count: 'exact', head: true }).eq('learner_id', learner.id).gte('reminder_sent_at', since),
      supabase.from('daily_plans').select('id', { count: 'exact', head: true }).eq('user_id', learner.id).gte('reminder_sent_at', since),
    ]);
    const room = MAX_PER_DAY - ((recentTodos ?? 0) + (recentSessions ?? 0));
    if (room <= 0) {
      reasons.push('daily-cap');
      skipped++;
      continue;
    }
    const chosen = items.slice(0, room);

    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', learner.id);
    if (!subs?.length) {
      reasons.push('no-device');
      skipped++;
      continue;
    }

    const tasks: ReminderTask[] = chosen.map((c) => ({ text: c.text, time: c.time }));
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
      const stamp = { reminder_sent_at: now.toISOString() };
      const todoIds = chosen.filter((c) => c.kind === 'todo').map((c) => c.id);
      const sessionIds = chosen.filter((c) => c.kind === 'session').map((c) => c.id);
      if (todoIds.length) await supabase.from('todos').update(stamp).in('id', todoIds);
      if (sessionIds.length) await supabase.from('daily_plans').update(stamp).in('id', sessionIds);
      await supabase.from('activity_log').insert({
        learner_id: learner.id,
        event_type: 'todo_reminder_sent',
        metadata: { count: chosen.length },
      });
    }
  }

  return NextResponse.json({ ok: true, candidates: candidates?.length ?? 0, learners: learners?.length ?? 0, sent, skipped, failed, reasons });
}
