'use client';

import CardChevron from '@/components/CardChevron';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getLocaleConfig } from '@/config/locales';
import { fetchStreak } from '@/lib/streak';
import { initialAllowed, isFresh, markInitialUsed } from '@/lib/fresh';
import { toDateStr } from '@/lib/todo/parseTodo';
import { fetchTodos, removeTodo, setTodoCompleted, signedPhotoUrl, type Todo } from '@/lib/todo/todos';
import { useToast } from '@/components/i18n/ToastProvider';
import TodoCheck from '@/components/todo/TodoCheck';
import NewTodoSheet from '@/components/todo/NewTodoSheet';

const VISIBLE = 5;
const SETTLE_MS = 1100;
const ADDED_KEYS = ['a1', 'a2', 'a3'] as const;
const DONE_KEYS = ['c1', 'c2', 'c3', 'c4'] as const;

function pick<T extends readonly string[]>(keys: T): T[number] {
  return keys[Math.floor(Math.random() * keys.length)];
}

/** Home screen "To-do" card: today's list, tick-off with a little payoff, and the + Add sheet. */
export default function TodoCard({
  userId,
  sessionsDone,
  sessionsLeft,
  initialTodos,
  initialStreak,
  renderedAt,
}: {
  userId: string;
  sessionsDone: number;
  sessionsLeft: number;
  /** Loaded by the server with the page, so the list is there straight away. */
  initialTodos?: Todo[];
  initialStreak?: number;
  renderedAt?: number;
}) {
  const t = useTranslations('todo');
  const locale = useLocale();
  const intl = getLocaleConfig(locale).intl;
  const { show } = useToast();
  const useServerData = useRef(!!initialTodos && initialAllowed('todos')).current;
  const [todos, setTodos] = useState<Todo[] | null>(useServerData ? (initialTodos ?? null) : null);
  const [streak, setStreak] = useState(useServerData ? (initialStreak ?? 0) : 0);
  const [editing, setEditing] = useState<Todo | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [celebrating, setCelebrating] = useState<Set<string>>(new Set());
  const [settling, setSettling] = useState<Set<string>>(new Set());
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    let cancelled = false;
    markInitialUsed('todos');
    if (useServerData && isFresh(renderedAt)) {
      // The server sent the last day and a half of ticked-off items; keep only today's, by this phone's midnight.
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      setTodos((prev) => (prev ?? []).filter((x) => !x.completed || (x.completed_at !== null && new Date(x.completed_at) >= midnight)));
    } else {
      fetchTodos(userId).then((rows) => !cancelled && setTodos(rows));
      fetchStreak().then((row) => !cancelled && row && setStreak(row.current_streak));
    }
    const pending = timers.current;
    return () => {
      cancelled = true;
      pending.forEach(clearTimeout);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const todayStr = toDateStr(new Date());
  const tomorrowStr = toDateStr(new Date(Date.now() + 86_400_000));

  // Open ones first (soonest due), then the day's ticked-off ones - but a row that was
  // just ticked stays where it is for a moment so the payoff is seen where it happened.
  const ordered = useMemo(() => {
    const list = todos ?? [];
    const open = (x: Todo) => !x.completed || settling.has(x.id);
    const rank = (x: Todo) => `${x.due_date}T${x.due_time ?? '99:99'}`;
    return [...list.filter(open).sort((a, b) => (rank(a) < rank(b) ? -1 : 1)), ...list.filter((x) => !open(x))];
  }, [todos, settling]);

  const openCount = (todos ?? []).filter((x) => !x.completed).length;
  const visible = showAll ? ordered : ordered.slice(0, VISIBLE);

  function whenLabel(todo: Todo) {
    const day =
      todo.due_date < todayStr
        ? t('earlier')
        : todo.due_date === todayStr
          ? t('today')
          : todo.due_date === tomorrowStr
            ? t('tomorrow')
            : new Date(`${todo.due_date}T12:00:00`).toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short' });
    return todo.due_time ? `${day}, ${todo.due_time.slice(0, 5)}` : day;
  }

  const toggle = useCallback(
    async (todo: Todo) => {
      const next = !todo.completed;
      setTodos((prev) =>
        (prev ?? []).map((x) =>
          x.id === todo.id ? { ...x, completed: next, completed_at: next ? new Date().toISOString() : null } : x
        )
      );
      if (next) {
        setCelebrating((s) => new Set(s).add(todo.id));
        setSettling((s) => new Set(s).add(todo.id));
        navigator.vibrate?.(12);
        const id = setTimeout(() => {
          setSettling((s) => {
            const n = new Set(s);
            n.delete(todo.id);
            return n;
          });
        }, SETTLE_MS);
        timers.current.push(id);
        const remaining = (todos ?? []).filter((x) => !x.completed && x.id !== todo.id).length;
        show(remaining === 0 ? t('allClear') : t(`completed.${pick(DONE_KEYS)}`));
      } else {
        setCelebrating((s) => {
          const n = new Set(s);
          n.delete(todo.id);
          return n;
        });
      }
      const ok = await setTodoCompleted(userId, todo.id, next);
      if (!ok) {
        // Put it back rather than pretend it saved.
        setTodos((prev) => (prev ?? []).map((x) => (x.id === todo.id ? { ...x, completed: todo.completed, completed_at: todo.completed_at } : x)));
      }
    },
    [todos, userId, show, t]
  );

  async function remove(todo: Todo) {
    if (await removeTodo(todo)) {
      setTodos((prev) => (prev ?? []).filter((x) => x.id !== todo.id));
      setOpenRow(null);
    }
  }

  async function toggleRow(todo: Todo) {
    const opening = openRow !== todo.id;
    setOpenRow(opening ? todo.id : null);
    if (opening && todo.photo_url && !photoUrls[todo.id]) {
      const url = await signedPhotoUrl(todo.photo_url);
      if (url) setPhotoUrls((p) => ({ ...p, [todo.id]: url }));
    }
  }

  const empty = todos !== null && todos.length === 0;
  const allClear = todos !== null && todos.length > 0 && openCount === 0;
  const summary =
    todos === null ? '' : openCount > 0 ? t('leftCount', { count: openCount }) : empty ? t('emptyTitle') : t('allClear');

  return (
    <section className="neu-raised neu-plan-card mt-5 mb-4 rounded-neu-md px-[16px] py-[14px]" aria-labelledby="todo-heading">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="todo-body"
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          <span className="min-w-0">
            <span id="todo-heading" className="block font-heading text-[22px] font-bold tracking-[-0.02em] text-text-primary">
              {t('title')}
            </span>
            <span className="block truncate font-body text-[11.5px] text-text-muted">{summary}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={t('addAria')}
          className="nm-raised rounded-full px-4 py-2 font-heading text-[14px] font-bold text-orange-text"
        >
          {t('add')}
        </button>
        <CardChevron open={open} onClick={() => setOpen((v) => !v)} controls="todo-body" labelledBy="todo-heading" />
      </div>

      {open && (
      <div id="todo-body" className="todo-in">
      {todos === null && <div className="mt-3 h-[44px] animate-pulse rounded-neu-sm bg-card" aria-hidden="true" />}

      {empty && (
        <div className="py-3 text-center">
          <p className="font-heading text-[14px] font-bold text-text-primary">{t('emptyTitle')}</p>
          <p className="mt-1 font-body text-[12.5px] text-text-muted">{t('emptyBody')}</p>
        </div>
      )}

      {allClear && (
        <p className="todo-in py-1 font-body text-[13px] font-medium text-teal">{t('allClear')}</p>
      )}

      <ul className="mt-1">
        {visible.map((todo) => {
          const isOpen = openRow === todo.id;
          const hasMore = !!todo.note || !!todo.photo_url;
          return (
            <li key={todo.id} className="border-t border-line first:border-t-0">
              <div className="flex items-center gap-1">
                <TodoCheck
                  checked={todo.completed}
                  celebrate={celebrating.has(todo.id)}
                  label={t(todo.completed ? 'markNotDone' : 'markDone', { task: todo.text })}
                  onToggle={() => toggle(todo)}
                />
                <button type="button" onClick={() => toggleRow(todo)} className="min-w-0 flex-1 py-2 text-left">
                  <span
                    className={`todo-strike inline-block max-w-full truncate align-top font-body text-[14px] font-medium text-text-primary ${
                      todo.completed ? 'todo-strike-done' : ''
                    }`}
                  >
                    {todo.text}
                  </span>
                  <span
                    className={`block font-body text-[11.5px] ${
                      !todo.completed && todo.due_date < todayStr ? 'text-orange-text' : 'text-text-muted'
                    }`}
                  >
                    {whenLabel(todo)}
                    {hasMore && ' · …'}
                  </span>
                </button>
                {!todo.completed && (
                  <button
                    type="button"
                    onClick={() => setEditing(todo)}
                    aria-label={t('edit', { task: todo.text })}
                    className="flex h-[36px] w-[32px] flex-shrink-0 items-center justify-center text-text-muted"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M4 20h4L19 9a2.1 2.1 0 00-3-3L5 17l-1 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    </svg>
                  </button>
                )}
                {!todo.completed && (
                  <button
                    type="button"
                    onClick={() => remove(todo)}
                    aria-label={t('remove', { task: todo.text })}
                    className="flex h-[36px] w-[30px] flex-shrink-0 items-center justify-center text-text-muted"
                  >
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                      <path d="M1 1L10 10M10 1L1 10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </div>
              {isOpen && hasMore && (
                <div className="todo-in pb-3 pl-[34px]">
                  {todo.note && <p className="whitespace-pre-wrap font-body text-[13px] text-text-body">{todo.note}</p>}
                  {todo.photo_url && photoUrls[todo.id] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrls[todo.id]} alt={t('photo')} className="mt-2 max-h-[220px] rounded-[12px] object-cover" />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {ordered.length > VISIBLE && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-1 w-full py-2 font-body text-[12.5px] font-medium text-text-muted">
          {showAll ? t('showLess') : t('showAll', { count: ordered.length })}
        </button>
      )}

      </div>
      )}

      {editing && (
        <NewTodoSheet
          userId={userId}
          editing={editing}
          onClose={() => setEditing(null)}
          onAdded={(saved) => {
            setTodos((prev) => (prev ?? []).map((x) => (x.id === saved.id ? saved : x)));
            setEditing(null);
          }}
          onDeleted={(gone) => {
            setTodos((prev) => (prev ?? []).filter((x) => x.id !== gone.id));
            setEditing(null);
            setOpenRow(null);
          }}
        />
      )}

      {sheetOpen && (
        <NewTodoSheet
          userId={userId}
          streak={streak}
          sessions={{ sessionsDone, sessionsLeft }}
          onClose={() => setSheetOpen(false)}
          onAdded={(todo) => {
            setTodos((prev) => [...(prev ?? []), todo]);
            setSheetOpen(false);
            setOpen(true);
            show(t(`added.${pick(ADDED_KEYS)}`));
          }}
        />
      )}
    </section>
  );
}
