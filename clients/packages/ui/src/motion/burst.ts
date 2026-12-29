import { prefersReducedMotion } from './gsap';

const COLOURS = ['#65FAC3', '#1FA97B', '#A798F8', '#6F5DE6', '#DDF078', '#111318'] as const;

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Seven small rings leave one after another, grow a little and pop. */
function bubbles(box: DOMRect) {
  for (let index = 0; index < 7; index++) {
    const size = between(6, 13);
    const bubble = document.createElement('i');
    bubble.className = 'yb-bit';
    bubble.setAttribute('aria-hidden', 'true');
    Object.assign(bubble.style, {
      left: `${box.left + box.width / 2 - size / 2}px`,
      top: `${box.top + 6}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: '99px',
      border: `1.5px solid ${COLOURS[index % 4]}`,
      background: `${COLOURS[index % 4]}40`,
    });
    document.body.append(bubble);
    const x = between(-26, 26);
    const y = between(-62, -30);
    const flight = bubble.animate(
      [
        { transform: 'scale(0.3)', opacity: 0 },
        { transform: `translate(${x * 0.35}px, ${y * 0.45}px) scale(0.9)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${x}px, ${y}px) scale(1.1)`, opacity: 1, offset: 0.85 },
        { transform: `translate(${x}px, ${y - 3}px) scale(1.7)`, opacity: 0 },
      ],
      { duration: 680, delay: index * 45, easing: 'ease-out', fill: 'both' },
    );
    flight.onfinish = () => bubble.remove();
    flight.oncancel = () => bubble.remove();
  }
}

/**
 * Bits in our colours fly out of an element. `spark` is a small ring of dots, for a saved project.
 * `bubbles` rise from the open section of the phone's bar. `confetti` is for good news only: a client registered, a plan paid.
 */
export function burst(element: Element | null, kind: 'spark' | 'bubbles' | 'confetti' = 'spark') {
  if (!element || prefersReducedMotion() || typeof element.animate !== 'function') return;
  const box = element.getBoundingClientRect();
  if (kind === 'bubbles') return bubbles(box);
  const confetti = kind === 'confetti';
  const count = confetti ? 46 : 12;

  for (let index = 0; index < count; index++) {
    const bit = document.createElement('i');
    const size = confetti ? between(6, 11) : between(4, 7);
    bit.className = 'yb-bit';
    bit.setAttribute('aria-hidden', 'true');
    Object.assign(bit.style, {
      left: `${box.left + (confetti ? between(0, box.width) : box.width / 2) - size / 2}px`,
      top: `${box.top + box.height / 2 - size / 2}px`,
      width: `${size}px`,
      height: `${confetti && index % 3 === 0 ? size * 0.45 : size}px`,
      borderRadius: confetti && index % 2 === 0 ? '2px' : '99px',
      background: COLOURS[index % COLOURS.length],
    });
    document.body.append(bit);

    const angle = (index / count) * Math.PI * 2;
    const reach = between(26, 40);
    const x = confetti ? between(-190, 190) : Math.cos(angle) * reach;
    const y = confetti ? between(-210, -80) : Math.sin(angle) * reach;
    const frames: Keyframe[] = confetti
      ? [
          { transform: 'none', opacity: 1, easing: 'cubic-bezier(.15,.8,.4,1)' },
          { transform: `translate(${x * 0.8}px, ${y}px) rotate(${between(-260, 260)}deg)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
          { transform: `translate(${x}px, ${y + between(230, 380)}px) rotate(${between(-620, 620)}deg)`, opacity: 0 },
        ]
      : [
          { transform: 'scale(0.4)', opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x * 1.2}px, ${y * 1.2}px) scale(0)`, opacity: 0 },
        ];
    const flight = bit.animate(frames, { duration: confetti ? between(1300, 2000) : 620, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' });
    flight.onfinish = () => bit.remove();
    flight.oncancel = () => bit.remove();
  }
}
