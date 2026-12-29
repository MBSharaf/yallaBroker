import { prefersReducedMotion } from './gsap';

/** Buttons that a drop of colour spreads through when they are pressed. */
const PRESSED = '.s-pill, .pub-btn, .pub-round';
/** Everything that follows the pointer: light on buttons, and cards that lean. */
const FOLLOWS = `${PRESSED}, .s-photo, .s-lift, .yb-tilt, .yb-spot`;

const place = { x: 0, y: 0 };

/** Where the last press was, or the middle of the focused element when a key did it. */
export function lastPress() {
  return { ...place };
}

function setPlace(element: HTMLElement, x: number, y: number) {
  const box = element.getBoundingClientRect();
  if (!box.width || !box.height) return;
  element.style.setProperty('--mx', `${x - box.left}px`);
  element.style.setProperty('--my', `${y - box.top}px`);
  element.style.setProperty('--px', ((2 * (x - box.left)) / box.width - 1).toFixed(3));
  element.style.setProperty('--py', ((2 * (y - box.top)) / box.height - 1).toFixed(3));
}

function level(element: HTMLElement) {
  element.style.removeProperty('--px');
  element.style.removeProperty('--py');
}

const closest = (event: Event, selector: string) =>
  event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;

/** One set of listeners for the whole page, so no button or card needs its own. Returns a function that stops it. */
export function startPointerMotion() {
  let followed: HTMLElement | null = null;
  let frame = 0;

  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const next = closest(event, FOLLOWS);
    if (followed && followed !== next) level(followed);
    followed = next;
    cancelAnimationFrame(frame);
    if (!next || prefersReducedMotion()) return;
    frame = requestAnimationFrame(() => setPlace(next, event.clientX, event.clientY));
  };

  const leave = () => {
    cancelAnimationFrame(frame);
    if (followed) level(followed);
    followed = null;
  };

  const press = (event: PointerEvent) => {
    place.x = event.clientX;
    place.y = event.clientY;
    const button = closest(event, PRESSED);
    if (!button || prefersReducedMotion() || button.matches(':disabled, [data-disabled]')) return;
    setPlace(button, event.clientX, event.clientY);
    const size = Math.hypot(button.offsetWidth, button.offsetHeight);
    button.animate(
      { '--yb-rr': ['0px', `${size}px`], opacity: [0.85, 0] },
      { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)', pseudoElement: '::after' },
    );
  };

  const key = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const box = document.activeElement?.getBoundingClientRect();
    if (!box) return;
    place.x = box.left + box.width / 2;
    place.y = box.top + box.height / 2;
  };

  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('pointerdown', press, { passive: true });
  document.addEventListener('keydown', key);
  document.documentElement.addEventListener('pointerleave', leave);
  return () => {
    leave();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerdown', press);
    document.removeEventListener('keydown', key);
    document.documentElement.removeEventListener('pointerleave', leave);
  };
}
