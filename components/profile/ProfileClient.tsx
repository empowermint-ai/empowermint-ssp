'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getLocaleConfig } from '@/config/locales';
import { useLanguage } from '@/components/i18n/LanguageProvider';
import LanguageSheet from '@/components/i18n/LanguageSheet';
import ReminderSheet from '@/components/push/ReminderSheet';
import InstallInstructionsModal from '@/components/InstallInstructionsModal';
import NavArrows from '@/components/NavArrows';
import AboutYouSheet from '@/components/profile/AboutYouSheet';
import { formatBirthday, type Birthday, type DateWords } from '@/lib/birthday';
import { applyUpdate, newerVersionAvailable } from '@/lib/appUpdate';
import { useInstallPromptState } from '@/lib/installPrompt';
import { supabase } from '@/lib/supabaseClient';
import { removeAvatar, saveAvatar, signedAvatarUrl, squareAvatar } from '@/lib/avatar';

function Chevron() {
  return (
    <svg className="rtl:-scale-x-100 flex-shrink-0 text-text-muted" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
      <path d="M1 1L7 7L1 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Row({
  label,
  value,
  onClick,
  href,
  last,
  danger,
}: {
  label: string;
  value?: string;
  onClick?: () => void;
  href?: string;
  last?: boolean;
  danger?: boolean;
}) {
  const cls = `flex w-full items-center justify-between gap-3 px-[18px] py-[15px] text-start font-body text-[14.5px] ${
    last ? '' : 'border-b border-line'
  } ${danger ? 'text-error font-medium' : 'text-text-primary'}`;
  const inner = (
    <>
      <span>{label}</span>
      {!danger && (
        <span className="flex min-w-0 items-center gap-2">
          {value && <span className="truncate text-[13px] text-text-muted">{value}</span>}
          <Chevron />
        </span>
      )}
    </>
  );
  return href ? (
    <a href={href} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

/** Profile: your plan, payment method, and the app's settings in one place. */
export default function ProfileClient({
  userId,
  name,
  grade,
  avatarPath,
  avatarUrl,
  birthdayAvailable,
  birthday: savedBirthday,
  city: savedCity,
  dateWords,
}: {
  userId: string;
  name: string;
  grade: string | null;
  avatarPath: string | null;
  avatarUrl: string | null;
  birthdayAvailable: boolean;
  birthday: Birthday | null;
  city: string | null;
  dateWords: DateWords;
}) {
  const router = useRouter();
  const t = useTranslations('profile');
  const tSettings = useTranslations('settings');
  const tBirthday = useTranslations('birthday');
  const tCity = useTranslations('city');
  const { locale, enabled } = useLanguage();
  const { canInstall, isIOS, isStandalone, promptInstall } = useInstallPromptState();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [editing, setEditing] = useState<'birthday' | 'city' | null>(null);
  const [birthday, setBirthday] = useState(savedBirthday);
  const [city, setCity] = useState(savedCity);
  useEffect(() => setBirthday(savedBirthday), [savedBirthday]);
  useEffect(() => setCity(savedCity), [savedCity]);
  const closeEditing = useCallback(() => setEditing(null), []);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [photoPath, setPhotoPath] = useState(avatarPath);
  const [photoUrl, setPhotoUrl] = useState(avatarUrl);
  const [photoBusy, setPhotoBusy] = useState(false);

  // The server sends fresh props after router.refresh() below; keep what is on screen in step.
  useEffect(() => {
    setPhotoPath(avatarPath);
    setPhotoUrl(avatarUrl);
  }, [avatarPath, avatarUrl]);
  const [photoError, setPhotoError] = useState(false);

  async function onPickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same file again still fires
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(false);
    const blob = await squareAvatar(file);
    const path = blob ? await saveAvatar(userId, blob, photoPath) : null;
    const url = path ? await signedAvatarUrl(path) : null;
    if (path && url) {
      setPhotoPath(path);
      setPhotoUrl(url);
      // Next.js keeps recently visited screens (Home, Profile) for ~30 s; without this, tapping
      // back to Home would still show the old photo, whose file has just been deleted.
      router.refresh();
    } else {
      setPhotoError(true);
    }
    setPhotoBusy(false);
  }

  async function onRemovePhoto() {
    if (!photoPath) return;
    setPhotoBusy(true);
    setPhotoError(false);
    if (await removeAvatar(userId, photoPath)) {
      setPhotoPath(null);
      setPhotoUrl(null);
      router.refresh();
    } else {
      setPhotoError(true);
    }
    setPhotoBusy(false);
  }

  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest'>('idle');
  async function checkUpdates() {
    setUpdateStatus('checking');
    if (await newerVersionAvailable()) return applyUpdate();
    setUpdateStatus('latest');
    setTimeout(() => setUpdateStatus('idle'), 3000);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  async function install() {
    if (canInstall) await promptInstall();
    else setInstallOpen(true);
  }

  const initial = (name.trim()[0] ?? '?').toUpperCase();

  return (
    <>
      <NavArrows showForward={false} />

      <div className="mt-4 flex flex-col items-center text-center">
        <div className="relative">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickPhoto} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy}
            aria-label={photoUrl ? t('photoChange') : t('photoAdd')}
            className="relative flex h-[96px] w-[96px] items-center justify-center overflow-hidden rounded-full bg-orange font-heading text-[38px] font-bold text-black ring-1 ring-black/10 disabled:opacity-60 dark:ring-white/15"
          >
            {initial}
            {photoUrl && (
              // The initial stays underneath until the photo has painted over it.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
          </button>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 end-0 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-bg text-text-primary shadow-[0_0_0_1.5px_var(--color-line),0_2px_6px_rgba(0,0,0,0.12)]"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="12" cy="13" r="3.2" stroke="currentColor" strokeWidth="2" />
            </svg>
          </span>
        </div>

        <h1 className="mt-4 w-full truncate font-heading text-[24px] font-bold leading-[1.2] tracking-[-0.02em] text-text-primary">
          {name || t('title')}
        </h1>
        <p className="mt-1 font-body text-[14px] leading-none text-text-muted">{grade ?? t('title')}</p>

        {/* One fixed-height slot, so the page below does not jump when a photo is added or removed. */}
        <button
          type="button"
          onClick={photoPath ? onRemovePhoto : () => fileRef.current?.click()}
          disabled={photoBusy}
          className="mt-3 flex h-[32px] items-center rounded-full px-3 font-body text-[13px] font-medium text-text-muted disabled:opacity-60"
        >
          {photoPath ? t('photoRemove') : t('photoAdd')}
        </button>
        {photoError && (
          <p role="alert" className="font-body text-[12.5px] text-error">
            {t('photoError')}
          </p>
        )}
      </div>

      <section className="neu-raised mt-6 rounded-neu-md px-[18px] py-[16px]" aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="font-body text-[12px] font-bold uppercase tracking-[0.5px] text-text-muted">
          {t('planTitle')}
        </h2>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <p className="font-heading text-[20px] font-bold text-text-primary">{t('planFree')}</p>
          <p className="font-body text-[13px] text-text-muted">{t('planPriceFree')}</p>
        </div>
        <p className="mt-2 font-body text-[13px] leading-relaxed text-text-body">{t('planBody')}</p>
        <p className="mt-3 rounded-neu-sm bg-orange/10 px-3 py-2 font-body text-[12.5px] font-medium text-orange-text">
          {t('planSoon')}
        </p>
      </section>

      <section className="neu-raised mt-4 rounded-neu-md px-[18px] py-[16px]" aria-labelledby="pay-heading">
        <h2 id="pay-heading" className="font-body text-[12px] font-bold uppercase tracking-[0.5px] text-text-muted">
          {t('paymentTitle')}
        </h2>
        <p className="mt-2 font-body text-[14px] text-text-primary">{t('paymentNone')}</p>
        <p className="mt-1 font-body text-[12.5px] text-text-muted">{t('paymentBody')}</p>
      </section>

      <section className="neu-raised mt-4 overflow-hidden rounded-neu-md">
        {enabled.length > 1 && (
          <Row label={tSettings('language')} value={getLocaleConfig(locale).nativeName} onClick={() => setLanguageOpen(true)} />
        )}
        {birthdayAvailable && (
          <>
            <Row
              label={tBirthday('rowLabel')}
              value={birthday ? formatBirthday(birthday, dateWords) : tBirthday('rowAdd')}
              onClick={() => setEditing('birthday')}
            />
            <Row label={tCity('label')} value={city ?? tBirthday('rowAdd')} onClick={() => setEditing('city')} />
          </>
        )}
        <Row label={t('notifications')} onClick={() => setReminderOpen(true)} />
        {!isStandalone && <Row label={tSettings('addToHome')} onClick={install} />}
        <Row label={tSettings('manage')} onClick={() => router.push('/subjects/manage')} />
        <Row label={t('account')} onClick={() => router.push('/account')} />
        <Row label={t('checkUpdates')} value={updateStatus === 'checking' ? t('checking') : updateStatus === 'latest' ? t('upToDate') : undefined} onClick={checkUpdates} />
        <Row label={t('help')} href="mailto:ebrahim@empowermint.co.za" />
        <Row label={tSettings('logout')} onClick={logout} danger last />
      </section>

      {languageOpen && <LanguageSheet source="settings" onClose={() => setLanguageOpen(false)} />}
      {reminderOpen && <ReminderSheet onClose={() => setReminderOpen(false)} />}
      {installOpen && <InstallInstructionsModal isIOS={isIOS} onClose={() => setInstallOpen(false)} />}
      {editing && (
        <AboutYouSheet
          userId={userId}
          ask={{ [editing]: true }}
          current={{ birthday, city }}
          words={dateWords}
          onSaved={(next) => {
            setBirthday(next.birthday);
            setCity(next.city);
            // So Home (kept by the browser for ~30 s) sees the change straight away.
            router.refresh();
          }}
          onClose={closeEditing}
        />
      )}
    </>
  );
}
