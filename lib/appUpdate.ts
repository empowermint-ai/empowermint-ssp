'use client';

/** The version this open app was loaded with. */
export const LOADED_BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';

/** True when a newer version has been deployed than the one this open app is running. */
export async function newerVersionAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const { build } = (await res.json()) as { build?: string };
    return !!build && build !== LOADED_BUILD;
  } catch {
    return false; // offline: nothing to do
  }
}

/** Load the newest version: refresh the service worker, then reload the page. */
export async function applyUpdate(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.update();
  } catch {
    // reloading is enough
  }
  window.location.reload();
}
