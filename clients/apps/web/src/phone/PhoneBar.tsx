import { NOTCH, notchMove, notchPath } from '@yallabroker/core';
import { burst, prefersReducedMotion } from '@yallabroker/ui';
import type { Icon } from '@yallabroker/ui/icons';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** The bar at the bottom of a phone. Its links and buttons hold a `PhoneBarItem`, and the open one has `aria-current`. */
export function PhoneBar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav className="s-bot" aria-label={label}>
      <Notch />
      {children}
    </nav>
  );
}

export function PhoneBarItem({ icon: Icon, label, badge = false }: { icon: Icon; label: string; badge?: boolean }) {
  return (
    <>
      <span className="s-bot-ic">
        <Icon aria-hidden className="size-5.5" />
        {badge && <span aria-hidden className="s-bot-badge" />}
      </span>
      <span className="s-bot-name">{label}</span>
    </>
  );
}

/** The public pages each bring their own bar, so the ball starts from where it was in the one that just left. */
const JUST_LEFT = 1500;
let last = { x: 0, time: -JUST_LEFT };

/** The bar's own shape: a ball hops to the open section, the bar makes room for it, and a few bubbles rise. */
function Notch() {
  const box = useRef<HTMLSpanElement>(null);
  const shape = useRef<SVGPathElement>(null);
  const ball = useRef<HTMLElement>(null);
  const now = useRef({ x: 0, open: 0, frame: 0, link: null as Element | null });

  useLayoutEffect(() => {
    const state = now.current;
    return () => {
      cancelAnimationFrame(state.frame);
      if (state.open > 0) last = { x: state.x, time: performance.now() };
      state.link = null;
    };
  }, []);

  useLayoutEffect(() => {
    const bar = box.current?.parentElement;
    const state = now.current;
    if (!bar) return;

    const draw = (x: number, open: number, lift = 0, stretch = 1) => {
      state.x = x;
      state.open = open;
      const width = bar.clientWidth;
      if (!width || !shape.current || !ball.current) return;
      shape.current.setAttribute('d', notchPath(width, x, open));
      ball.current.style.transform = `translate(${x - NOTCH.ball / 2}px, ${-lift}px) scale(${stretch * Math.min(1, open * 1.6)}, ${(2 - stretch) * Math.min(1, open * 1.6)})`;
    };

    const goal = () => {
      const link = bar.querySelector<HTMLElement>(':scope > [aria-current]');
      return { link, x: link ? link.offsetLeft + link.offsetWidth / 2 : state.x };
    };

    const { link, x } = goal();
    if (link !== state.link) {
      if (!state.link && performance.now() - last.time < JUST_LEFT) state.x = last.x;
      const wasOpen = state.link !== null || state.x > 0;
      state.link = link;
      cancelAnimationFrame(state.frame);
      if (!link || !wasOpen || !bar.clientWidth || prefersReducedMotion()) draw(x, link ? 1 : 0);
      else {
        const from = state.x;
        const began = performance.now();
        const step = (time: number) => {
          const share = Math.min(1, Math.max(0, (time - began) / NOTCH.duration));
          const at = notchMove(from, x, share);
          draw(at.x, at.open, at.lift, at.stretch);
          if (share < 1) state.frame = requestAnimationFrame(step);
          else burst(ball.current, 'bubbles');
        };
        state.frame = requestAnimationFrame(step);
      }
    }

    if (typeof ResizeObserver === 'undefined') return;
    // Turning the phone, or a wider window, moves the sections.
    let width = bar.clientWidth;
    const watcher = new ResizeObserver(() => {
      if (bar.clientWidth === width) return;
      width = bar.clientWidth;
      cancelAnimationFrame(state.frame);
      const place = goal();
      draw(place.x, place.link ? 1 : 0);
    });
    watcher.observe(bar);
    return () => watcher.disconnect();
  });

  return (
    <span ref={box} aria-hidden className="s-bot-back">
      <svg>
        <path ref={shape} />
      </svg>
      <i ref={ball} />
    </span>
  );
}
