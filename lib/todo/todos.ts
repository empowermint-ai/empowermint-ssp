import { supabase } from '@/lib/supabaseClient';
import { logActivity } from '@/lib/logActivity';
import { toDateStr } from '@/lib/todo/parseTodo';

export interface Todo {
  id: string;
  text: string;
  due_date: string;
  due_time: string | null;
  note: string | null;
  photo_url: string | null;
  completed: boolean;
  completed_at: string | null;
  remind: boolean;
}

export const TODO_COLUMNS = 'id, text, due_date, due_time, note, photo_url, completed, completed_at, remind';
const COLUMNS = TODO_COLUMNS;

/** Everything still open, plus whatever was ticked off today (so the day's wins stay visible). */
export async function fetchTodos(userId: string): Promise<Todo[]> {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const [open, doneToday] = await Promise.all([
    supabase
      .from('todos')
      .select(COLUMNS)
      .eq('learner_id', userId)
      .eq('completed', false)
      .order('due_date', { ascending: true })
      .order('due_time', { ascending: true, nullsFirst: false })
      .limit(100),
    supabase
      .from('todos')
      .select(COLUMNS)
      .eq('learner_id', userId)
      .eq('completed', true)
      .gte('completed_at', midnight.toISOString())
      .order('completed_at', { ascending: true }),
  ]);
  return [...(open.data ?? []), ...(doneToday.data ?? [])] as Todo[];
}

export interface NewTodo {
  text: string;
  due_date: string;
  due_time: string | null;
  note: string | null;
  photo: Blob | null;
  /** Opt-in push shortly before due_time. Only meaningful when due_time is set. */
  remind: boolean;
}

export async function addTodo(userId: string, input: NewTodo): Promise<Todo | null> {
  let photoPath: string | null = null;
  if (input.photo) {
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from('todo-photos')
      .upload(path, input.photo, { contentType: 'image/jpeg' });
    // A failed photo should not lose the to-do itself.
    if (!error) photoPath = path;
  }
  const { data, error } = await supabase
    .from('todos')
    .insert({
      learner_id: userId,
      text: input.text,
      due_date: input.due_date,
      due_time: input.due_time,
      note: input.note,
      photo_url: photoPath,
      remind: input.remind && !!input.due_time,
    })
    .select(COLUMNS)
    .single();
  if (error || !data) return null;
  void logActivity(userId, 'todo_added', {
    has_time: !!input.due_time,
    has_note: !!input.note,
    has_photo: !!photoPath,
    has_reminder: input.remind && !!input.due_time,
    due_today: input.due_date === toDateStr(new Date()),
  });
  return data as Todo;
}

export interface TodoEdit {
  text: string;
  due_date: string;
  due_time: string | null;
  note: string | null;
  remind: boolean;
}

/** Saves changes to a to-do. A moved time (or a freshly switched-on reminder) is allowed to remind again. */
export async function updateTodo(userId: string, before: Todo, edit: TodoEdit): Promise<Todo | null> {
  const remind = edit.remind && !!edit.due_time;
  const rescheduled = before.due_date !== edit.due_date || (before.due_time ?? null) !== edit.due_time || before.remind !== remind;
  const { data, error } = await supabase
    .from('todos')
    .update({
      text: edit.text,
      due_date: edit.due_date,
      due_time: edit.due_time,
      note: edit.note,
      remind,
      ...(rescheduled ? { reminder_sent_at: null } : {}),
    })
    .eq('id', before.id)
    .select(COLUMNS)
    .single();
  if (error || !data) return null;
  void logActivity(userId, 'todo_edited', { rescheduled, has_reminder: remind });
  return data as Todo;
}

export async function setTodoCompleted(userId: string, id: string, completed: boolean): Promise<boolean> {
  const { error } = await supabase
    .from('todos')
    .update({ completed, completed_at: completed ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return false;
  if (completed) void logActivity(userId, 'todo_completed', { todo_id: id });
  return true;
}

export async function removeTodo(todo: Todo): Promise<boolean> {
  const { error } = await supabase.from('todos').delete().eq('id', todo.id);
  if (error) return false;
  if (todo.photo_url) void supabase.storage.from('todo-photos').remove([todo.photo_url]);
  return true;
}

export async function signedPhotoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('todo-photos').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** Shrinks a phone photo to a sensible size before it is uploaded. */
export async function shrinkPhoto(file: File, maxEdge = 1600): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82));
  } catch {
    return null;
  }
}
