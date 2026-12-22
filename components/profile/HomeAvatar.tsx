'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { signedAvatarUrl } from '@/lib/avatar';

// Remembered for the visit, so going Home -> Profile -> Home does not flash the initial again.
const urlCache = new Map<string, string>();

/**
 * The small circle beside the greeting on Home: the learner's photo, or their orange
 * initial if they have not added one. Tapping it opens Profile. The photo link is fetched
 * after the page is on screen (the photos are private, so the link has to be signed), which
 * keeps Home as fast as before.
 */
export default function HomeAvatar({ name, avatarPath }: { name: string; avatarPath: string | null }) {
  const t = useTranslations('profile');
  const [url, setUrl] = useState<string | null>(avatarPath ? (urlCache.get(avatarPath) ?? null) : null);

  useEffect(() => {
    if (!avatarPath || urlCache.has(avatarPath)) {
      setUrl(avatarPath ? (urlCache.get(avatarPath) ?? null) : null);
      return;
    }
    let cancelled = false;
    signedAvatarUrl(avatarPath).then((signed) => {
      if (cancelled || !signed) return;
      urlCache.set(avatarPath, signed);
      setUrl(signed);
    });
    return () => {
      cancelled = true;
    };
  }, [avatarPath]);

  const initial = (name.trim()[0] ?? '?').toUpperCase();

  return (
    <Link
      href="/profile"
      aria-label={t('title')}
      className="relative flex h-[44px] w-[44px] flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-orange font-heading text-[18px] font-bold text-black ring-1 ring-black/10 dark:ring-white/15"
    >
      {initial}
      {url && (
        // The initial stays underneath until the photo has painted over it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
    </Link>
  );
}
