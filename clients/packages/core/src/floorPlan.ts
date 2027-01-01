import { furnish, type Shape } from './furniture';

/** Rooms read from a developer's drawing. Positions are from 0 to 1000 over the whole page. See docs/n8n-drawings/README.md. */
export interface DrawingRoom {
  id: string;
  type: string;
  label?: string | null;
  box: number[];
  points?: number[][] | null;
  dimensionsM?: number[] | null;
}

export interface DrawingPlan {
  rooms: DrawingRoom[];
  doors: { kind: string; between: string[]; at: number[] }[];
  windows: { room: string; side: string; from: number; to: number }[];
}

export interface UnitDrawing {
  /** Missing when the page also shows units that this reader may not see. Only the plan is shown then. */
  url: string | null;
  width: number;
  height: number;
  /** The part of the page that shows this unit. */
  box: number[];
  /** Missing when the drawing was not read well enough. The original is shown then. */
  plan: DrawingPlan | null;
}

export interface MasterPlan {
  url: string;
  width: number;
  height: number;
  x: number | null;
  y: number | null;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Side = 'top' | 'right' | 'bottom' | 'left';
export type Floor = 'wood' | 'tile' | 'stone' | 'deck' | 'grass';

export interface PlanRoom {
  id: string;
  type: string;
  /** Which one it is among rooms of its type, from 1. Zero when it is the only one. */
  number: number;
  box: Rect;
  /** The largest rectangle inside the room: furniture and the name go there. */
  main: Rect;
  outline: [number, number][];
  floor: Floor;
  /** Metres from left to right and from top to bottom, as written on the drawing. */
  size: { w: number; h: number } | null;
  furniture: Shape[];
  /** Where the name covers the least furniture. */
  name: { x: number; y: number };
}

export interface FloorPlan {
  width: number;
  height: number;
  rooms: PlanRoom[];
  walls: Rect[];
  glass: Rect[];
  rails: Rect[];
  /** Quarter circles that show how a door opens, as SVG paths. */
  swings: string[];
}

/** The longer side of every plan, so that walls and names look the same on all of them. */
const SIDE = 1000;
export const WALL = 14;
const RAIL = 5;
const MARGIN = 24;
/** Edges this close are the two faces of one wall, or one wall read twice. With written sizes it is a thick wall in metres, between these two limits. */
const SAME_WALL = { least: 26, most: 45, metres: 0.35 };
const DOOR_M = 0.9;
const SLIDING_M = 2.4;
const STEP_M = 0.6;
const USUAL_FLAT_M = 11;
const OPEN_AIR = new Set(['terrace', 'balcony', 'garden', 'roof']);
const FLOORS: Record<string, Floor> = {
  kitchen: 'tile', bathroom: 'tile', toilet: 'tile', laundry: 'tile', corridor: 'stone', entrance: 'stone', stairs: 'stone', storage: 'stone',
  terrace: 'deck', balcony: 'deck', roof: 'deck', garden: 'grass',
};
const OUTSIDE = -1;

interface Segment {
  /** True for a wall from top to bottom. */
  down: boolean;
  at: number;
  from: number;
  to: number;
  /** The rooms on the left or upper side, and on the right or lower side. */
  before: number;
  after: number;
}

/**
 * Moves edges that belong to one wall to one line. Returns the line for every edge that was given.
 * The two ends of one room never share a line, or a very narrow room would disappear.
 */
function lines(values: number[], ends: [number, number][], near: number) {
  const line = new Map<number, number>();
  let group: number[] = [];
  const close = () => {
    const middle = Math.round(((group[0] ?? 0) + (group.at(-1) ?? 0)) / 2);
    for (const value of group) line.set(value, middle);
    group = [];
  };
  for (const value of [...new Set(values)].sort((a, b) => a - b)) {
    const isOtherEnd = ends.some(([start, end]) => end === value && start < end && group.includes(start));
    if (group.length > 0 && (isOtherEnd || value - (group[0] ?? 0) > near)) close();
    group.push(value);
  }
  if (group.length > 0) close();
  return line;
}

const isInside = (x: number, y: number, corners: number[][]) =>
  corners.reduce((inside, [x1 = 0, y1 = 0], i) => {
    const [x2 = 0, y2 = 0] = corners[(i + 1) % corners.length] ?? [];
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !inside : inside;
  }, false);

const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** The written sizes in the order width, height. The drawing says "3.85 x 3.60" without saying which is which. */
function sizeOf({ dimensionsM }: DrawingRoom, box: Rect) {
  const [a, b] = dimensionsM ?? [];
  if (!a || !b) return null;
  const shape = box.w / box.h;
  return Math.abs(Math.log(shape / (a / b))) <= Math.abs(Math.log(shape / (b / a))) ? { w: a, h: b } : { w: b, h: a };
}

/** How many units of the plan are one metre, by the rooms with a written size. */
const perMetreOf = (rooms: DrawingRoom[], boxes: (Rect | null)[]) =>
  middleOf(rooms.flatMap((room, i) => { const box = boxes[i]; const size = box && sizeOf(room, box); return size ? [box.w / size.w, box.h / size.h] : []; }));

function boundsOf(corners: number[][]): Rect {
  const [xs, ys] = [corners.map(([x = 0]) => x), corners.map(([, y = 0]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Turns the rooms that were read into a clean plan: straight shared walls, doors and windows cut into them, and furniture. */
export function layOutPlan({ plan, width, height }: Pick<UnitDrawing, 'plan' | 'width' | 'height'>): FloorPlan | null {
  if (!plan || plan.rooms.length === 0) return null;
  const corners = plan.rooms.map(({ box: [x1 = 0, y1 = 0, x2 = 0, y2 = 0], points }) => points ?? [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]);
  const all = corners.flat();
  const left = Math.min(...all.map(([x = 0]) => x));
  const top = Math.min(...all.map(([, y = 0]) => y));
  const wide = ((Math.max(...all.map(([x = 0]) => x)) - left) * width) / 1000;
  const tall = ((Math.max(...all.map(([, y = 0]) => y)) - top) * height) / 1000;
  const scale = SIDE / Math.max(wide, tall);
  if (!Number.isFinite(scale)) return null;
  const toX = (x: number) => MARGIN + ((x - left) * width * scale) / 1000;
  const toY = (y: number) => MARGIN + ((y - top) * height * scale) / 1000;

  const raw = corners.map((room) => room.map(([x = 0, y = 0]) => [toX(x), toY(y)]));
  const read = raw.map(boundsOf);
  const near = Math.min(SAME_WALL.most, Math.max(SAME_WALL.least, SAME_WALL.metres * (perMetreOf(plan.rooms, read) ?? 0)));
  const lineX = lines(raw.flat().map(([x = 0]) => x), read.map(({ x, w }) => [x, x + w]), near);
  const lineY = lines(raw.flat().map(([, y = 0]) => y), read.map(({ y, h }) => [y, y + h]), near);
  const tidy = raw.map((room) => room.map(([x = 0, y = 0]) => [lineX.get(x) ?? x, lineY.get(y) ?? y]));
  const xs = [...new Set(lineX.values())];
  const ys = [...new Set(lineY.values())];

  // Which room every cell belongs to. A smaller room wins where two still overlap.
  const areaOf = (room: number[][]) => Math.abs(room.reduce((sum, [x1 = 0, y1 = 0], i) => { const [x2 = 0, y2 = 0] = room[(i + 1) % room.length] ?? []; return sum + x1 * y2 - x2 * y1; }, 0)) / 2;
  const order = tidy.map((_, i) => i).sort((a, b) => areaOf(tidy[a] ?? []) - areaOf(tidy[b] ?? []));
  const cells = ys.slice(1).map((y2, j) => xs.slice(1).map((x2, i) => {
    const [x, y] = [((xs[i] ?? 0) + x2) / 2, ((ys[j] ?? 0) + y2) / 2];
    return order.find((room) => isInside(x, y, tidy[room] ?? [])) ?? OUTSIDE;
  }));
  const cell = (i: number, j: number) => cells[j]?.[i] ?? OUTSIDE;

  const segments: Segment[] = [];
  const add = (next: Segment) => {
    const last = segments.at(-1);
    if (last && last.down === next.down && last.at === next.at && last.to === next.from && last.before === next.before && last.after === next.after) last.to = next.to;
    else segments.push(next);
  };
  ys.forEach((y, j) => xs.slice(1).forEach((x2, i) => {
    const [before, after] = [cell(i, j - 1), cell(i, j)];
    if (before !== after) add({ down: false, at: y, from: xs[i] ?? 0, to: x2, before, after });
  }));
  xs.forEach((x, i) => ys.slice(1).forEach((y2, j) => {
    const [before, after] = [cell(i - 1, j), cell(i, j)];
    if (before !== after) add({ down: true, at: x, from: ys[j] ?? 0, to: y2, before, after });
  }));

  const boxes = plan.rooms.map((_, room): Rect | null => {
    const own = cells.flatMap((row, j) => row.flatMap((id, i) => (id === room ? [[i, j] as const] : [])));
    if (own.length === 0) return null;
    const [x1, x2] = [Math.min(...own.map(([i]) => xs[i] ?? 0)), Math.max(...own.map(([i]) => xs[i + 1] ?? 0))];
    const [y1, y2] = [Math.min(...own.map(([, j]) => ys[j] ?? 0)), Math.max(...own.map(([, j]) => ys[j + 1] ?? 0))];
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  });
  const sizes = plan.rooms.map((room, i) => { const box = boxes[i]; return box ? sizeOf(room, box) : null; });
  const perMetre = perMetreOf(plan.rooms, boxes) ?? SIDE / USUAL_FLAT_M;

  const indexOf = new Map(plan.rooms.map(({ id }, i) => [id, i]));
  const isOpenAir = (room: number) => OPEN_AIR.has(plan.rooms[room]?.type ?? '');
  const isRail = ({ before, after }: Segment) => (before === OUTSIDE && isOpenAir(after)) || (after === OUTSIDE && isOpenAir(before)) || (before !== OUTSIDE && after !== OUTSIDE && isOpenAir(before) && isOpenAir(after));

  // Doors and windows are cut out of the walls they are on.
  const cuts = new Map<Segment, { from: number; to: number; glass: boolean }[]>();
  const cut = (segment: Segment, from: number, to: number, glass: boolean) => {
    const start = Math.max(from, segment.from + WALL / 2);
    const end = Math.min(to, segment.to - WALL / 2);
    if (end - start < WALL || (cuts.get(segment) ?? []).some((other) => start < other.to && end > other.from)) return null;
    cuts.set(segment, [...(cuts.get(segment) ?? []), { from: start, to: end, glass }]);
    return { start, end };
  };
  const swings: string[] = [];
  const doorways: Rect[] = [];
  for (const { kind, between, at: [ax = 0, ay = 0] } of plan.doors) {
    const [a, b] = between.map((id) => (id === 'outside' ? OUTSIDE : indexOf.get(id)));
    if (a === undefined || b === undefined) continue;
    const [x, y] = [toX(ax), toY(ay)];
    const away = ({ down, at, from, to }: Segment) => { const [across, along] = down ? [x, y] : [y, x]; return Math.hypot(across - at, Math.max(0, from - along, along - to)); };
    const wall = segments.filter((s) => (s.before === a && s.after === b) || (s.before === b && s.after === a)).sort((s, t) => away(s) - away(t))[0];
    if (!wall) continue;
    const room = wall.to - wall.from - WALL;
    const size = Math.min(kind === 'sliding' ? Math.max(SLIDING_M * perMetre, room * 0.8) : DOOR_M * perMetre, room);
    const along = Math.min(Math.max(wall.down ? y : x, wall.from + WALL / 2 + size / 2), wall.to - WALL / 2 - size / 2);
    const hole = cut(wall, along - size / 2, along + size / 2, kind === 'sliding');
    if (!hole) continue;
    const { start, end } = hole;
    // A door needs its whole swing; an opening only a place to step into.
    const reach = (kind === 'door' ? size : STEP_M * perMetre) + WALL;
    doorways.push(wall.down ? { x: wall.at - reach, y: start, w: reach * 2, h: size } : { x: start, y: wall.at - reach, w: size, h: reach * 2 });
    if (kind !== 'door') continue;
    // It opens into the room that is not a passage.
    const isPassage = (id: number) => id === OUTSIDE || ['corridor', 'entrance'].includes(plan.rooms[id]?.type ?? '');
    const way = isPassage(wall.after) && !isPassage(wall.before) ? -1 : 1;
    const face = wall.at + (way * WALL) / 2;
    const tip = face + way * size;
    swings.push(wall.down ? `M${face} ${start}H${tip}A${size} ${size} 0 0 ${way > 0 ? 1 : 0} ${face} ${end}` : `M${start} ${face}V${tip}A${size} ${size} 0 0 ${way > 0 ? 0 : 1} ${end} ${face}`);
  }
  for (const { room, side, from, to } of plan.windows) {
    const id = indexOf.get(room);
    if (id === undefined) continue;
    const down = side === 'left' || side === 'right';
    const inner = side === 'left' || side === 'top' ? 'after' : 'before';
    const other = inner === 'after' ? 'before' : 'after';
    const [start, end] = down ? [toY(from), toY(to)] : [toX(from), toX(to)];
    for (const wall of segments) {
      if (wall.down === down && wall[inner] === id && (wall[other] === OUTSIDE || isOpenAir(wall[other]))) cut(wall, Math.max(start, wall.from + WALL), Math.min(end, wall.to - WALL), true);
    }
  }

  const walls: Rect[] = [];
  const glass: Rect[] = [];
  const rails: Rect[] = [];
  const strip = (down: boolean, at: number, from: number, to: number, thick: number): Rect => (down ? { x: at - thick / 2, y: from, w: thick, h: to - from } : { x: from, y: at - thick / 2, w: to - from, h: thick });
  for (const segment of segments) {
    const { down, at, from, to } = segment;
    const holes = (cuts.get(segment) ?? []).sort((a, b) => a.from - b.from);
    const thick = isRail(segment) ? RAIL : WALL;
    const into = isRail(segment) ? rails : walls;
    let start = from - thick / 2;
    for (const hole of holes) {
      into.push(strip(down, at, start, hole.from, thick));
      if (hole.glass) glass.push(strip(down, at, hole.from, hole.to, WALL));
      start = hole.to;
    }
    into.push(strip(down, at, start, to + thick / 2, thick));
  }

  const count = new Map<string, number>();
  const kinds = plan.rooms.map(({ type }) => type);
  const rooms = plan.rooms.flatMap(({ id, type }, i): PlanRoom[] => {
    const box = boxes[i];
    if (!box) return [];
    const number = (count.get(type) ?? 0) + 1;
    count.set(type, number);
    const main = largestRect(cells, i, xs, ys) ?? box;
    const inner = { x: main.x + WALL / 2, y: main.y + WALL / 2, w: main.w - WALL, h: main.h - WALL };
    const furniture = furnish(type, inner, perMetre, doorways);
    return [{
      id, type, box, main: inner, outline: outlineOf(segments, i), floor: FLOORS[type] ?? 'wood', size: sizes[i] ?? null,
      number: kinds.filter((kind) => kind === type).length > 1 ? number : 0,
      furniture, name: freeSpot(inner, furniture),
    }];
  });
  return { width: Math.max(...xs) + MARGIN, height: Math.max(...ys) + MARGIN, rooms, walls, glass, rails, swings };
}

const NAME = { w: 150, h: 40 };
const TRIES = [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9];

/** Tries places from the middle outward and takes the one where the name covers the least furniture. */
function freeSpot(room: Rect, furniture: Shape[]) {
  const [w, h] = [Math.min(NAME.w, room.w), Math.min(NAME.h, room.h)];
  let best = { x: room.x + room.w / 2, y: room.y + room.h / 2, covered: Infinity };
  for (const v of TRIES) {
    for (const u of TRIES) {
      const [x, y] = [room.x + w / 2 + (room.w - w) * u, room.y + h / 2 + (room.h - h) * v];
      const covered = furniture.reduce((sum, shape) => {
        const [left, top, right, bottom] = shape.kind === 'rect' ? [shape.x, shape.y, shape.x + shape.w, shape.y + shape.h] : [shape.x - shape.rx, shape.y - shape.ry, shape.x + shape.rx, shape.y + shape.ry];
        return sum + Math.max(0, Math.min(right, x + w / 2) - Math.max(left, x - w / 2)) * Math.max(0, Math.min(bottom, y + h / 2) - Math.max(top, y - h / 2));
      }, 0);
      if (covered < best.covered) best = { x, y, covered };
    }
  }
  return { x: best.x, y: best.y };
}

/** The largest rectangle of cells that lies in one room. */
function largestRect(cells: number[][], room: number, xs: number[], ys: number[]) {
  let best: Rect | null = null;
  for (let top = 0; top < cells.length; top += 1) {
    for (let left = 0; left < (cells[top]?.length ?? 0); left += 1) {
      let right = cells[top]?.length ?? 0;
      for (let bottom = top; bottom < cells.length && cells[bottom]?.[left] === room; bottom += 1) {
        let end = left;
        while (end < right && cells[bottom]?.[end] === room) end += 1;
        right = end;
        const rect = { x: xs[left] ?? 0, y: ys[top] ?? 0, w: (xs[right] ?? 0) - (xs[left] ?? 0), h: (ys[bottom + 1] ?? 0) - (ys[top] ?? 0) };
        if (!best || rect.w * rect.h > best.w * best.h) best = rect;
      }
    }
  }
  return best;
}

/** Walks around a room along its walls. */
function outlineOf(segments: Segment[], room: number): [number, number][] {
  // Each side keeps the room on its right hand, so the end of one is the start of the next.
  const sides = segments.filter((s) => s.before === room || s.after === room).map(({ down, at, from, to, after }) => {
    const isForward = down ? after !== room : after === room;
    const [start, end] = isForward ? [from, to] : [to, from];
    return down ? { a: [at, start] as [number, number], b: [at, end] as [number, number] } : { a: [start, at] as [number, number], b: [end, at] as [number, number] };
  });
  const path: [number, number][] = [];
  let side = sides.shift();
  while (side) {
    path.push(side.a);
    const [x, y] = side.b;
    const next = sides.findIndex(({ a }) => a[0] === x && a[1] === y);
    side = next < 0 ? undefined : sides.splice(next, 1)[0];
  }
  return path.filter(([x, y], i) => {
    const [px, py] = path.at(i - 1) ?? [x, y];
    const [nx, ny] = path[(i + 1) % path.length] ?? [x, y];
    return !((px === x && x === nx) || (py === y && y === ny));
  });
}

export const WALL_HEIGHT = 50;
export const RAIL_HEIGHT = 16;
export const FURNITURE_HEIGHT = 12;
const TILT = (50 * Math.PI) / 180;
const SPIN = (-18 * Math.PI) / 180;

export type Matrix = [number, number, number, number, number, number];

export interface Face {
  points: [number, number][];
  kind: 'front' | 'side' | 'glass' | 'rail';
  /** Larger is nearer to the reader. */
  depth: number;
}

/**
 * The plan seen from above at an angle, for apps that can only draw flat shapes.
 * `rise` goes from 0, flat, to 1, standing. Draw the floor, then faces and furniture by depth, then the tops of the walls.
 */
export function raisePlan(plan: FloorPlan, rise: number) {
  const [cx, cy] = [plan.width / 2, plan.height / 2];
  const [spin, tilt] = [SPIN * rise, TILT * rise];
  const [cos, sin, flat, up] = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt)];
  const matrix = (z: number): Matrix => [cos, sin * flat, -sin, cos * flat, cx - cx * cos + cy * sin, cy - (cx * sin + cy * cos) * flat - z * rise * up];
  const at = (x: number, y: number, z: number): [number, number] => {
    const [a, b, c, d, e, f] = matrix(z);
    return [a * x + c * y + e, b * x + d * y + f];
  };
  const depthOf = (x: number, y: number) => (x - cx) * sin + (y - cy) * cos;
  const faces: Face[] = [];
  if (rise > 0) {
    // Only two sides of a wall face the reader at this angle: the lower one and the left one.
    const stand = ({ x, y, w, h }: Rect, height: number, front: Face['kind'], side: Face['kind']) => {
      const upright = (ax: number, ay: number, bx: number, by: number, kind: Face['kind']) =>
        faces.push({ kind, depth: depthOf((ax + bx) / 2, (ay + by) / 2), points: [at(ax, ay, 0), at(bx, by, 0), at(bx, by, height), at(ax, ay, height)] });
      upright(x, y + h, x + w, y + h, front);
      upright(x, y, x, y + h, side);
    };
    for (const wall of plan.walls) stand(wall, WALL_HEIGHT, 'front', 'side');
    for (const rail of plan.rails) stand(rail, RAIL_HEIGHT, 'rail', 'rail');
    for (const pane of plan.glass) stand(pane, WALL_HEIGHT, 'glass', 'glass');
    faces.sort((a, b) => a.depth - b.depth);
  }
  const corners = [[0, 0], [plan.width, 0], [plan.width, plan.height], [0, plan.height]].map(([x = 0, y = 0]) => at(x, y, 0));
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys) - WALL_HEIGHT * rise * up];
  const frame: Rect = { x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
  return { matrix, at, depthOf, faces, frame };
}
