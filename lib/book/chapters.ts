export interface Chapter {
  id: number;
  title: string;
  order: number;
  is_free: boolean;
  content_ref: string;
}

export const FIRST_PAGE = 1;
export const LAST_PAGE = 106;

export function pageRange(chapter: Pick<Chapter, 'content_ref'>): [number, number] {
  const [first, last] = chapter.content_ref.split('-').map(Number);
  return [first, last];
}

export function chapterOfPage<T extends Pick<Chapter, 'content_ref'>>(chapters: T[], page: number): T | null {
  return (
    chapters.find((c) => {
      const [first, last] = pageRange(c);
      return page >= first && page <= last;
    }) ?? null
  );
}

export function isOpen(chapter: Pick<Chapter, 'order' | 'is_free'>, unlocked: number): boolean {
  return chapter.is_free || chapter.order <= unlocked;
}
