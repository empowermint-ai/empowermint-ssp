// The opening screen (components/OpeningScreen.tsx) covers the app for its first few seconds.

export const OPENING_ID = 'ssp-opening';

/** Parent email links and password resets are not someone opening the planner. */
const SKIP = '^/(parent-|reset-password)';

/** How long the screen is up, fade included. Matches .opening in globals.css. */
export const OPENING_MS = 3850;
/** sessionStorage: when this app open's screen started (ms), or 0 once it has been tapped away. */
export const OPENING_KEY = 'ssp-opening-at';

/**
 * Runs in <head>, before anything is painted. The screen plays once per app open, but opening the
 * app can load more than one page (a signed-in learner passes through "/" to Plan), so a page that
 * loads while it is still playing carries on from the same point instead of cutting it short.
 * A tap skips it, which has to work before the app's scripts have loaded.
 */
export const OPENING_SCRIPT = `(function(){var d=document.documentElement,k='${OPENING_KEY}';
try{var s=sessionStorage.getItem(k),t=s===null?0:Date.now()-s;
if(t>=${OPENING_MS}||/${SKIP.replace(/\//g, '\\/')}/.test(location.pathname)){d.classList.add('opening-off')}
else if(s===null){requestAnimationFrame(function(){if(sessionStorage.getItem(k)===null)sessionStorage.setItem(k,Date.now())})}
else{d.style.setProperty('--opening-at',t+'ms')}}catch(e){}
document.addEventListener('click',function(e){var o=e.target.closest&&e.target.closest('#${OPENING_ID}');
if(o){o.style.display='none';try{sessionStorage.setItem(k,0)}catch(x){}}},true)})()`;

/** Resolves once the opening screen is gone. Anything that plays once and vanishes waits for it. */
export function whenOpeningDone(): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      const screen = document.getElementById(OPENING_ID);
      if (!screen || screen.getClientRects().length === 0 || getComputedStyle(screen).visibility === 'hidden') {
        resolve();
      } else {
        setTimeout(check, 100);
      }
    };
    check();
  });
}
