import { daylightAt } from '@yallabroker/core';
import { useNow } from '../session/useNow';

/**
 * The project's photo behind the top of a page. On a phone it fills the screen from edge to edge, under the page's
 * name. On a computer it is only the glow of its colours. The light on it follows the clock.
 */
export function Scene({ src }: { src: string | null | undefined }) {
  const now = useNow();
  return (
    <div aria-hidden className="s-scene" data-light={daylightAt(new Date(now).getHours())}>
      {src && <img src={src} alt="" referrerPolicy="no-referrer" fetchPriority="high" />}
    </div>
  );
}
