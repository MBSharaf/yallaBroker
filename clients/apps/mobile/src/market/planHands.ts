import { PanResponder, type GestureResponderEvent } from 'react-native';

export interface Held {
  x: number;
  y: number;
  zoom: number;
}

interface Seen extends Held {
  /** The zoom that shows the whole goal. */
  fit: number;
  /** Near means that one finger moves the plan. Before that, one finger scrolls the page. */
  isNear: boolean;
}

const MOVE = 8;
const FARTHEST = 0.6;
const CLOSEST = 4;

const read = ({ nativeEvent: { touches, pageX, pageY } }: GestureResponderEvent) => {
  const [a, b] = touches;
  return a && b ? { x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2, span: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) } : { x: pageX, y: pageY, span: 0 };
};

/** Fingers on the plan: two always zoom, and one moves it when it is near. */
export class PlanHands {
  private seen: Seen = { x: 0, y: 0, zoom: 1, fit: 1, isNear: false };
  private last = { x: 0, y: 0, span: 0 };

  constructor(private readonly hold: (change: (before: Held | undefined) => Held) => void) {}

  follow(seen: Seen) {
    this.seen = seen;
  }

  readonly handlers = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (event, { dx, dy }) => event.nativeEvent.touches.length === 2 || (this.seen.isNear && Math.hypot(dx, dy) > MOVE),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (event) => { this.last = read(event); },
    onPanResponderMove: (event) => {
      const [now, last] = [read(event), this.last];
      this.last = now;
      // A finger that comes or goes moves the middle; it must not move the plan.
      if ((now.span === 0) !== (last.span === 0)) return;
      const factor = now.span > 0 ? now.span / last.span : 1;
      this.hold((before) => {
        const from = before ?? this.seen;
        const zoom = Math.max(this.seen.fit * FARTHEST, Math.min(CLOSEST, from.zoom * factor));
        return { x: from.x - (now.x - last.x) / zoom, y: from.y - (now.y - last.y) / zoom, zoom };
      });
    },
  }).panHandlers;
}
