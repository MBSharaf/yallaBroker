/** Milliseconds of buzz and rest. `tap`: something was chosen. `done`: it worked. `wrong`: it did not. */
const BUZZ = { tap: 9, done: [12, 70, 20], wrong: [34, 60, 34] } as const;

/** The controls that answer the finger. A plain link or a quiet button stays quiet, or the phone never stops. */
const FELT = '.s-bot > :is(a, button), .s-tabs > :is(a, button), .s-heart, .s-main-pill, .pub-btn.is-main, [role="switch"], [role="tab"]';

/** A short buzz in the hand. Android browsers can do it. An iPhone lets only an installed app do it, so there nothing happens. */
export function haptic(kind: keyof typeof BUZZ) {
  if (typeof navigator.vibrate !== 'function' || !navigator.userActivation?.hasBeenActive) return;
  if (window.matchMedia('(pointer: coarse)').matches) navigator.vibrate(BUZZ[kind] as number | number[]);
}

/** One listener for the whole page. Returns a function that stops it. */
export function startHaptics() {
  const click = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest(FELT)) haptic('tap');
  };
  document.addEventListener('click', click);
  return () => document.removeEventListener('click', click);
}
