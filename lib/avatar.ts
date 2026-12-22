import { supabase } from '@/lib/supabaseClient';

const BUCKET = 'avatars';
const SIZE = 512;

/**
 * Crops the middle square out of a phone photo and shrinks it to 512 px, as a JPEG. The
 * orange circle is square, so cropping here means what the learner sees in the circle is
 * what is stored, and every upload stays tiny (usually 30-60 KB).
 */
export async function squareAvatar(file: File): Promise<Blob | null> {
  try {
    // 'from-image' applies the phone's rotation flag so portrait photos are not sideways.
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const edge = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    canvas
      .getContext('2d')
      ?.drawImage(bitmap, (bitmap.width - edge) / 2, (bitmap.height - edge) / 2, edge, edge, 0, 0, SIZE, SIZE);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85));
  } catch {
    return null;
  }
}

export async function signedAvatarUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** Uploads the new photo, points the profile at it, then deletes the old one. Returns the new path. */
export async function saveAvatar(userId: string, photo: Blob, oldPath: string | null): Promise<string | null> {
  // A new file name each time, so a changed photo is never served from an old cached copy.
  const path = `${userId}/${Date.now()}.jpg`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, photo, { contentType: 'image/jpeg' });
  if (uploadError) return null;
  const { error } = await supabase.from('users').update({ avatar_path: path }).eq('id', userId);
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return null;
  }
  if (oldPath) void supabase.storage.from(BUCKET).remove([oldPath]);
  return path;
}

export async function removeAvatar(userId: string, path: string): Promise<boolean> {
  const { error } = await supabase.from('users').update({ avatar_path: null }).eq('id', userId);
  if (error) return false;
  void supabase.storage.from(BUCKET).remove([path]);
  return true;
}
