import { useReducedMotion } from '@yallabroker/ui';
import { useEffect, useRef } from 'react';

const GAP = 34;
const LENGTH = 13;
/** How far the pointer is felt, in pixels. */
const REACH = 230;

/** Small needles behind a banner that turn towards the pointer. They sway when nobody points, and rest when not in view. */
export function CompassField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext('2d');
    if (!canvas || !pen) return;

    const pointer = { x: 0, y: 0, power: 0, inside: false };
    let needles: { x: number; y: number; angle: number }[] = [];
    let frame = 0;

    const draw = (time: number) => {
      const { clientWidth: width, clientHeight: height } = canvas;
      const dark = document.documentElement.classList.contains('dark');
      pointer.power += ((pointer.inside ? 1 : 0) - pointer.power) * 0.08;
      pen.clearRect(0, 0, width, height);
      pen.lineCap = 'round';
      for (const needle of needles) {
        const dx = pointer.x - needle.x;
        const dy = pointer.y - needle.y;
        const near = Math.max(0, 1 - Math.hypot(dx, dy) / REACH) * pointer.power;
        const sway = -0.6 + Math.sin(time / 1900 + needle.x / 170 + needle.y / 120) * 0.45;
        const goal = pointer.inside ? Math.atan2(dy, dx) : sway;
        // The short way round: a needle has no head, so half a turn is the same place.
        const turn = ((((goal - needle.angle) % Math.PI) + Math.PI * 1.5) % Math.PI) - Math.PI / 2;
        needle.angle += turn * (still ? 1 : 0.12);
        const size = LENGTH * (0.5 + near * 0.75);
        const x = Math.cos(needle.angle) * size;
        const y = Math.sin(needle.angle) * size;
        pen.beginPath();
        pen.moveTo(needle.x - x, needle.y - y);
        pen.lineTo(needle.x + x, needle.y + y);
        pen.lineWidth = 2 + near * 1.6;
        pen.strokeStyle = near > 0.02 ? `hsl(${252 - near * 92} ${60 + near * 10}% ${dark ? 70 : 62 - near * 18}% / ${0.16 + near * 0.6})` : dark ? 'rgb(255 255 255 / 0.09)' : 'rgb(17 19 24 / 0.09)';
        pen.stroke();
      }
      if (!still) frame = requestAnimationFrame(draw);
    };

    const measure = () => {
      const ratio = Math.min(2, window.devicePixelRatio);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      needles = [];
      for (let y = GAP / 2; y < canvas.clientHeight; y += GAP)
        for (let x = GAP / 2; x < canvas.clientWidth; x += GAP) needles.push({ x, y, angle: -0.6 });
      if (still) draw(0);
    };

    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
      pointer.inside = event.pointerType === 'mouse' && pointer.x > 0 && pointer.y > 0 && pointer.x < box.width && pointer.y < box.height;
    };

    const size = new ResizeObserver(measure);
    size.observe(canvas);
    if (still) return () => size.disconnect();

    const view = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting) frame = requestAnimationFrame(draw);
    });
    view.observe(canvas);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      view.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [still]);

  return <canvas ref={ref} aria-hidden className="pub-compass" />;
}
