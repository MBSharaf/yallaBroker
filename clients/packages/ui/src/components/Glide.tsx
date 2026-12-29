import { useLayoutEffect, useRef } from 'react';

/** Put it first in a menu or a switch. It lies behind the link or button that is on, and slides to the next one. */
export function Glide() {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const mark = ref.current;
    const menu = mark?.parentElement;
    if (!mark || !menu) return;

    const place = () => {
      const link = menu.querySelector<HTMLElement>(':scope > :is([aria-current], [aria-pressed="true"])');
      mark.hidden = !link;
      if (!link) return;
      mark.style.width = `${link.offsetWidth}px`;
      mark.style.height = `${link.offsetHeight}px`;
      // In Arabic the scroll bar is on the left, and `clientLeft` is its width.
      mark.style.transform = `translate(${link.offsetLeft - menu.clientLeft}px, ${link.offsetTop}px)`;
    };
    place();
    // The first place is where it starts, not somewhere it slides to.
    const frame = requestAnimationFrame(() => mark.classList.add('is-ready'));
    if (typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(frame);
    const watcher = new ResizeObserver(place);
    watcher.observe(menu);
    for (const child of menu.children) if (child !== mark) watcher.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  });

  return <span ref={ref} aria-hidden className="yb-glide" />;
}
