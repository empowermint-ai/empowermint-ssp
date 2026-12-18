'use client';

import { useTranslations } from 'next-intl';
import { useIntlTag } from '@/lib/i18n/intl';
import { useSubjectLabel } from '@/lib/i18n/useSubjectLabel';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { toDateStr } from '@/lib/todo/parseTodo';
import { removeTodo, setTodoCompleted, type Todo } from '@/lib/todo/todos';
import TodoCheck from '@/components/todo/TodoCheck';
import NewTodoSheet from '@/components/todo/NewTodoSheet';

interface ExamEntry {
  date: string;
  subject_name: string;
}

interface SessionEntry {
  id: string;
  date: string;
  subject_id: string;
  subject_name: string;
  completed: boolean;
}

export type TodoEntry = Todo;

interface SubjectOption {
  id: string;
  subject_name: string;
}

// 4 Jan 2021 was a Monday: seven consecutive days give Mon..Sun in any language.
function weekdayLabels(intlTag: string): string[] {
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2021, 0, 4 + i).toLocaleDateString(intlTag, { weekday: 'short' })
  );
}

/**
 * The round marker at the start of every row in the day panel. Exams, study sessions and
 * to-dos all use the same 24px circle, so the rows line up and read as one list.
 */
function RowMarker({
  kind,
  onStart,
  startLabel,
}: {
  kind: 'exam' | 'planned' | 'done' | 'missed';
  /** Today's unfinished session: the circle becomes a Start button that opens the study timer. */
  onStart?: () => void;
  startLabel?: string;
}) {
  const ring = kind === 'exam' ? 'border-orange' : kind === 'missed' ? 'border-red-600' : kind === 'done' ? 'border-done bg-done dark:border-[#3C8F6B]' : 'border-teal';
  const dot = kind === 'exam' ? 'bg-orange' : kind === 'missed' ? 'bg-red-600' : 'bg-teal';
  const circle = (
      <span className={`flex h-[24px] w-[24px] items-center justify-center rounded-full border-[1.8px] ${ring}`}>
        {kind === 'done' ? (
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
            <path d="M3 7.5L5.8 10.2L11 3.8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : onStart ? (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true" className="ms-[1px] rtl:-scale-x-100">
            <path d="M2 1.2L10.5 6L2 10.8V1.2Z" fill="currentColor" className="text-teal" />
          </svg>
        ) : (
          <span className={`h-[8px] w-[8px] rounded-full ${dot}`} />
        )}
      </span>
  );
  if (onStart) {
    return (
      <button type="button" onClick={onStart} aria-label={startLabel} className="nm-tap -ms-[0px] flex h-[44px] w-[34px] flex-shrink-0 items-center">
        {circle}
      </button>
    );
  }
  return (
    <span className="flex h-[44px] w-[34px] flex-shrink-0 items-center" aria-hidden="true">
      {circle}
    </span>
  );
}

export default function CalendarGrid({
  exams,
  sessions: initialSessions,
  subjects,
  todos: initialTodos,
  userId,
}: {
  exams: ExamEntry[];
  sessions: SessionEntry[];
  subjects: SubjectOption[];
  todos: TodoEntry[];
  userId: string;
}) {
  const t = useTranslations('calendar');
  const tTodo = useTranslations('todo');
  const router = useRouter();
  const intlTag = useIntlTag();
  const subjectLabel = useSubjectLabel();
  const todayStr = toDateStr(new Date()); // the learner's own today, not UTC's
  const today = new Date(`${todayStr}T00:00:00`);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [sessions, setSessions] = useState(initialSessions);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [todos, setTodos] = useState(initialTodos);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const [todoSheet, setTodoSheet] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoEntry | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, { exams: string[]; sessions: SessionEntry[] }>();
    for (const e of exams) {
      const entry = map.get(e.date) ?? { exams: [], sessions: [] };
      entry.exams.push(e.subject_name);
      map.set(e.date, entry);
    }
    for (const s of sessions) {
      const entry = map.get(s.date) ?? { exams: [], sessions: [] };
      entry.sessions.push(s);
      map.set(s.date, entry);
    }
    return map;
  }, [exams, sessions]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(intlTag, {
    month: 'long',
    year: 'numeric',
  });

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;

  const cells: (string | null)[] = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDate(dateStr: string) {
    setSelectedDate(dateStr);
    setPicking(false);
  }

  async function handleAddSession(subject: SubjectOption) {
    if (adding) return;
    setAdding(true);

    const sessionOrder = sessions.filter((s) => s.date === selectedDate).length + 1;

    const { data, error } = await supabase
      .from('daily_plans')
      .insert({
        user_id: userId,
        subject_id: subject.id,
        plan_date: selectedDate,
        session_order: sessionOrder,
      })
      .select('id, completed')
      .single();

    setAdding(false);

    if (error || !data) return;

    setSessions((prev) => [
      ...prev,
      {
        id: data.id,
        date: selectedDate,
        subject_id: subject.id,
        subject_name: subject.subject_name,
        completed: data.completed,
      },
    ]);
    setPicking(false);
  }

  const todosByDate = useMemo(() => {
    const map = new Map<string, TodoEntry[]>();
    for (const x of todos) map.set(x.due_date, [...(map.get(x.due_date) ?? []), x]);
    return map;
  }, [todos]);
  const selectedTodos = todosByDate.get(selectedDate) ?? [];

  async function toggleTodo(todo: TodoEntry) {
    const next = !todo.completed;
    setTodos((prev) => prev.map((x) => (x.id === todo.id ? { ...x, completed: next } : x)));
    setCelebrating(next ? todo.id : null);
    if (!(await setTodoCompleted(userId, todo.id, next))) {
      setTodos((prev) => prev.map((x) => (x.id === todo.id ? { ...x, completed: !next } : x)));
    }
  }

  async function deleteTodo(todo: TodoEntry) {
    setTodos((prev) => prev.filter((x) => x.id !== todo.id));
    if (!(await removeTodo(todo))) setTodos((prev) => [...prev, todo]);
  }

  /** Show a to-do on the day it now belongs to, even if the learner moved it in the sheet. */
  function showOnItsDay(date: string) {
    setSelectedDate(date);
    const d = new Date(`${date}T12:00:00`);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }

  const selected = byDate.get(selectedDate);
  const selectedLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString(intlTag, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const canAddSession = selectedDate >= todayStr;
  const canAddTodo = selectedDate >= todayStr;

  return (
    <div className="flex flex-col flex-1">
      <div className="neu-raised rounded-neu-md mt-4 px-[14px] py-[14px]">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label={t('prevMonth')}
            className="text-text-primary text-[19px] leading-none p-2"
          >
            <span className="inline-block rtl:-scale-x-100">‹</span>
          </button>
          <p className="font-heading font-bold text-[15px] text-text-primary">{monthLabel}</p>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label={t('nextMonth')}
            className="text-text-primary text-[19px] leading-none p-2"
          >
            <span className="inline-block rtl:-scale-x-100">›</span>
          </button>
        </div>

        <div className="grid grid-cols-7 mt-3 text-center">
          {weekdayLabels(intlTag).map((d) => (
            <span key={d} className="font-body text-[10px] text-text-muted uppercase">
              {d}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1 mt-1">
        {cells.map((dateStr, i) => {
          if (!dateStr) return <div key={i} />;

          const day = Number(dateStr.slice(-2));
          const entry = byDate.get(dateStr);
          const isToday = dateStr === todayStr;
          const isSelected = dateStr === selectedDate;
          const isExam = Boolean(entry?.exams.length);
          const hasMissed = entry?.sessions.some((s) => !s.completed && s.date < todayStr);
          const hasStudy = entry?.sessions.length;
          const hasTodo = Boolean(todosByDate.get(dateStr)?.length);

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => selectDate(dateStr)}
              className="flex flex-col items-center justify-center py-[4px]"
            >
              <span
                className={`flex items-center justify-center w-[26px] h-[26px] rounded-full font-body text-[12px] ${
                  isSelected
                    ? 'bg-navy text-white'
                    : isExam
                      ? 'bg-orange text-white'
                      : isToday
                        ? 'border-[1.5px] border-purple text-text-primary'
                        : 'text-text-primary'
                }`}
              >
                {day}
              </span>
              <span className="flex gap-[3px] mt-[3px] h-[5px]">
                {hasMissed ? (
                  <span className="w-[5px] h-[5px] rounded-full bg-error" />
                ) : hasStudy ? (
                  <span className="w-[5px] h-[5px] rounded-full bg-teal" />
                ) : null}
                {hasTodo && <span className="w-[5px] h-[5px] rounded-full bg-text-primary" />}
              </span>
            </button>
          );
        })}
        </div>
      </div>

      <div className="flex items-center gap-4 mt-4 flex-wrap">
        <span className="flex items-center gap-[6px] font-body text-[11px] text-text-muted">
          <span className="w-[7px] h-[7px] rounded-full bg-orange" /> {t('legendExam')}
        </span>
        <span className="flex items-center gap-[6px] font-body text-[11px] text-text-muted">
          <span className="w-[7px] h-[7px] rounded-full border-[1.5px] border-purple" /> {t('legendToday')}
        </span>
        <span className="flex items-center gap-[6px] font-body text-[11px] text-text-muted">
          <span className="w-[7px] h-[7px] rounded-full bg-teal" /> {t('legendStudy')}
        </span>
        <span className="flex items-center gap-[6px] font-body text-[11px] text-text-muted">
          <span className="w-[7px] h-[7px] rounded-full bg-text-primary" /> {t('legendTodo')}
        </span>
        <span className="flex items-center gap-[6px] font-body text-[11px] text-text-muted">
          <span className="w-[7px] h-[7px] rounded-full bg-red-600" /> {t('legendMissed')}
        </span>
      </div>

      <div className="neu-raised mt-5 rounded-neu-sm px-[14px] py-[14px] flex-1">
        <p className="font-heading font-bold text-[13px] text-text-primary mb-2">{selectedLabel}</p>

        {(!selected || (selected.exams.length === 0 && selected.sessions.length === 0)) && selectedTodos.length === 0 ? (
          <p className="font-body text-[12px] text-text-muted mb-2">{t('empty')}</p>
        ) : (
          <div className="mb-1">
            {selected?.exams.map((name, i) => (
              <div key={`exam-${i}`} className="flex items-center gap-1">
                <RowMarker kind="exam" />
                <span className="min-w-0 flex-1 font-body text-[13px] text-text-primary">
                  {t('examLine', { subject: subjectLabel(name) })}
                </span>
              </div>
            ))}
            {selected?.sessions.map((s, i) => {
              const missed = !s.completed && s.date < todayStr;
              return (
                <div key={`session-${i}`} className="flex items-center gap-1">
                  <RowMarker
                    kind={s.completed ? 'done' : missed ? 'missed' : 'planned'}
                    onStart={!s.completed && s.date === todayStr ? () => router.push(`/timer/${s.id}`) : undefined}
                    startLabel={t('startSession', { subject: subjectLabel(s.subject_name) })}
                  />
                  <span className="min-w-0 flex-1 font-body text-[13px] text-text-primary">
                    {t('sessionLine', {
                      subject: subjectLabel(s.subject_name),
                      status: s.completed ? 'done' : missed ? 'missed' : 'planned',
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {selectedTodos.length > 0 && (
          <ul className="mb-2">
            {selectedTodos.map((todo) => (
              <li key={todo.id} className="flex items-center gap-1">
                <TodoCheck
                  checked={todo.completed}
                  celebrate={celebrating === todo.id}
                  label={tTodo(todo.completed ? 'markNotDone' : 'markDone', { task: todo.text })}
                  onToggle={() => toggleTodo(todo)}
                />
                <span className="min-w-0 flex-1 py-2">
                  <span className={`todo-strike inline-block max-w-full truncate align-top font-body text-[13px] text-text-primary ${todo.completed ? 'todo-strike-done' : ''}`}>
                    {todo.text}
                  </span>
                  {todo.due_time && <span className="ms-2 font-body text-[11.5px] text-text-muted">{todo.due_time.slice(0, 5)}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingTodo(todo)}
                  aria-label={tTodo('edit', { task: todo.text })}
                  className="flex h-[36px] w-[32px] flex-shrink-0 items-center justify-center text-text-muted"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M4 20h4L19 9a2.1 2.1 0 00-3-3L5 17l-1 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => deleteTodo(todo)}
                  aria-label={tTodo('remove', { task: todo.text })}
                  className="flex h-[36px] w-[30px] flex-shrink-0 items-center justify-center text-[20px] leading-none text-text-muted"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        {canAddTodo && (
          <button type="button" onClick={() => setTodoSheet(true)} className="mb-2 block font-body text-[12.5px] font-medium text-orange-text">
            {t('addTodo')}
          </button>
        )}

        {canAddSession && (
          <>
            {picking ? (
              <div className="flex flex-wrap gap-[8px] mt-1">
                {subjects.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={adding}
                    onClick={() => handleAddSession(s)}
                    className="font-body text-xs rounded-[8px] px-[10px] py-[6px] bg-orange/10 text-orange-text disabled:opacity-50"
                  >
                    {subjectLabel(s.subject_name)}
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="font-body text-[12.5px] font-medium text-orange-text"
              >
                {t('addSession')}
              </button>
            )}
          </>
        )}
      </div>

      {todoSheet && (
        <NewTodoSheet
          userId={userId}
          initialDate={selectedDate}
          onClose={() => setTodoSheet(false)}
          onAdded={(todo: Todo) => {
            setTodos((prev) => [...prev, todo]);
            showOnItsDay(todo.due_date);
            setTodoSheet(false);
          }}
        />
      )}

      {editingTodo && (
        <NewTodoSheet
          userId={userId}
          editing={editingTodo}
          onClose={() => setEditingTodo(null)}
          onAdded={(saved: Todo) => {
            setTodos((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
            showOnItsDay(saved.due_date);
            setEditingTodo(null);
          }}
          onDeleted={(gone: Todo) => {
            setTodos((prev) => prev.filter((x) => x.id !== gone.id));
            setEditingTodo(null);
          }}
        />
      )}
    </div>
  );
}
