/**
 * The bar at the bottom of a phone, on the website and in the app: a ball holds the open section's icon, and the
 * bar makes room for it. The app runs these on its animation thread, which is what the 'worklet' lines ask for.
 */
export const NOTCH = { height: 64, corner: 24, ball: 46, half: 41, depth: 31, duration: 560 } as const;

const CORNER_LEFT = 6;

/** The outline of the bar with a hollow at `x`. `open` is 0 for a plain bar and 1 for a full hollow. */
export function notchPath(width: number, x: number, open: number) {
  'worklet';
  const { height, corner, half, depth } = NOTCH;
  const deep = depth * open;
  const from = x - half;
  const to = x + half;
  // Near an end of the bar the corner gives way to the hollow.
  const left = Math.max(CORNER_LEFT, Math.min(corner, from));
  const right = Math.max(CORNER_LEFT, Math.min(corner, width - to));
  const start = Math.max(left, from);
  const end = Math.min(width - right, to);
  return [
    `M0 ${corner}`,
    `V${left}`,
    `Q0 0 ${left} 0`,
    `H${start}`,
    `C${x - half * 0.62} 0 ${x - half * 0.72} ${deep} ${x} ${deep}`,
    `C${x + half * 0.72} ${deep} ${x + half * 0.62} 0 ${end} 0`,
    `H${width - right}`,
    `Q${width} 0 ${width} ${right}`,
    `V${height - corner}`,
    `Q${width} ${height} ${width - corner} ${height}`,
    `H${corner}`,
    `Q0 ${height} 0 ${height - corner}`,
    'Z',
  ].join('');
}

/** Where the ball is after a share of its way (0 to 1). It hops in an arc, passes its place a little and settles. */
export function notchMove(from: number, to: number, share: number) {
  'worklet';
  const back = share - 1;
  const eased = 1 + 2.1 * back * back * back + 1.1 * back * back;
  const air = Math.sin(Math.PI * Math.min(1, share * 1.25));
  const far = Math.min(1, Math.abs(to - from) / 90);
  return {
    x: from + (to - from) * eased,
    lift: Math.max(0, air) * 20 * far,
    open: 1 - Math.max(0, air) * 0.4 * far,
    stretch: 1 + Math.sin(Math.PI * share) * 0.14 * far,
  };
}
