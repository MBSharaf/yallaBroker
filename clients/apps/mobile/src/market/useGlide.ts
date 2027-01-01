import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const SPEED = 6;
const REST = 0.002;

/** Moves a list of numbers toward a goal, frame by frame. A new goal turns it at once, from wherever it is. */
export function useGlide(goal: number[], start: number[] = goal) {
  const isStill = useReducedMotion();
  const [now, setNow] = useState(isStill ? goal : start);
  const place = useRef(now);
  const wanted = goal.join();
  useEffect(() => {
    const target = wanted.split(',').map(Number);
    const jump = isStill || place.current.length !== target.length;
    let last = Date.now();
    let frame = requestAnimationFrame(function step() {
      const time = Date.now();
      const share = jump ? 1 : 1 - Math.exp((-SPEED * Math.min(50, time - last)) / 1000);
      last = time;
      const next = target.map((value, i) => (place.current[i] ?? value) + (value - (place.current[i] ?? value)) * share);
      const isThere = next.every((value, i) => Math.abs(value - (target[i] ?? value)) <= Math.max(1, Math.abs(target[i] ?? 0)) * REST);
      place.current = isThere ? target : next;
      setNow(place.current);
      if (!isThere) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [wanted, isStill]);
  return now;
}
