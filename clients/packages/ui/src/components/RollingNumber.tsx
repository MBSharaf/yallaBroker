import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useReducedMotion } from '../motion/useReducedMotion';

/** A number with its signs, such as "1,284", "+12%" or "3.5". The signs stay on the side they were on. */
const RUN = /([+\-−$]?\d[\d.,:]*%?)/;

/**
 * Rolls the digits of a text to their value when it comes into view, and again when the value changes.
 * Screen readers, printing and people who asked for less motion get the plain text. Anything but text passes through.
 */
export function RollingNumber({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  const text = typeof children === 'number' || typeof children === 'string' ? String(children) : '';
  if (still || !/\d/.test(text)) return children;
  return <Wheels text={text} />;
}

function Wheels({ text }: { text: string }) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      setSeen(true);
      watcher.disconnect();
    });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);

  // The parts are <bdi> and not <span>, because the figures of a card style their <span>, <i> and <small>.
  return (
    <bdi ref={ref} className="yb-roll">
      <bdi className="sr-only">{text}</bdi>
      <bdi aria-hidden style={{ unicodeBidi: 'normal' }}>
        {text.split(RUN).map((part, index, parts) =>
          index % 2 === 0 ? (
            part
          ) : (
            <bdi key={index - parts.length} className="yb-roll-run">
              {[...part].map((sign, at) =>
                /\d/.test(sign) ? (
                  <bdi
                    key={at - part.length}
                    className="yb-digit"
                    style={{ '--d': seen ? Number(sign) : 0, '--i': Math.min(at, 8) } as CSSProperties}
                  >
                    <bdi>{sign}</bdi>
                    {/* The ten digits of the wheel are in the style sheet, so searching and copying never meet them. */}
                    <bdi />
                  </bdi>
                ) : (
                  <bdi key={at - part.length}>{sign}</bdi>
                ),
              )}
            </bdi>
          ),
        )}
      </bdi>
    </bdi>
  );
}
