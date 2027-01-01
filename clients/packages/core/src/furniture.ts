import type { Rect, Side } from './floorPlan';

/** A simple shape that the website and the phone app can both draw. */
export type Shape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; fill: string; line?: boolean }
  | { kind: 'oval'; x: number; y: number; rx: number; ry: number; fill: string; line?: boolean };

const WOOD = '#B98F63';
const LIGHT = '#D9BC97';
const FABRIC = '#CFCBC2';
const CUSHION = '#E3E0D8';
const DARK = '#33363F';
const WHITE = '#FBFAF7';
const STEEL = '#D5D8DB';
const COUNTER = '#EFECE4';
const WATER = '#DDEFEA';
const LEAF = '#5AA583';
const COVERS = { bedroom: '#BEF9E3', master_bedroom: '#D9D3FB', maid_room: '#E9DFCB' } as Record<string, string>;
const CLOTHES = ['#8B7BF7', '#33363F', '#9FD9C3', '#B9B4A8'];
const SIDES: Side[] = ['right', 'left', 'top', 'bottom'];
const GAP = 4;

type Draw = (width: number, depth: number) => Shape[];

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 4, line = true): Shape => ({ kind: 'rect', x, y, w, h, r, fill, line });
const oval = (x: number, y: number, rx: number, ry: number, fill: string, line = true): Shape => ({ kind: 'oval', x, y, rx, ry, fill, line });

/** Every piece is drawn with its back on the line y = 0 and its front toward larger y. */
const bed = (cover: string): Draw => (w, d) => [
  rect(0, 0, w, d * 0.05, WOOD, 3), rect(w * 0.03, d * 0.05, w * 0.94, d * 0.95, WHITE, 8), rect(w * 0.05, d * 0.38, w * 0.9, d * 0.6, cover, 7, false),
  rect(w * 0.1, d * 0.09, w * 0.36, d * 0.17, '#FFFFFF', 7), rect(w * 0.54, d * 0.09, w * 0.36, d * 0.17, '#FFFFFF', 7),
];
const stand: Draw = (w, d) => [rect(0, 0, w, d, LIGHT), oval(w / 2, d / 2, w * 0.2, w * 0.2, WHITE)];
const closet: Draw = (w, d) => {
  const count = Math.max(2, Math.floor(w / 24));
  return [rect(0, 0, w, d, LIGHT, 3), ...Array.from({ length: count }, (_, i) => rect((w / count) * i + w / count / 4, d * 0.18, w / count / 2, d * 0.64, CLOTHES[i % CLOTHES.length] ?? DARK, 2, false))];
};
const screen: Draw = (w, d) => [rect(0, 0, w, d, LIGHT), rect(w * 0.14, d * 0.3, w * 0.72, d * 0.28, DARK, 2, false)];
const sofa: Draw = (w, d) => {
  const seats = w > d * 2.2 ? 3 : 2;
  return [rect(0, 0, w, d, FABRIC, 11), ...Array.from({ length: seats }, (_, i) => rect(w * 0.08 + ((w * 0.84) / seats) * i + 1, d * 0.28, (w * 0.84) / seats - 2, d * 0.62, CUSHION, 7)), rect(w * 0.12, d * 0.34, d * 0.3, d * 0.3, '#9FD9C3', 5, false)];
};
const rug: Draw = (w, d) => [rect(0, 0, w, d, '#ECE6DA', 8, false), rect(w * 0.25, d * 0.26, w * 0.5, d * 0.48, WOOD, 8), oval(w * 0.6, d * 0.5, d * 0.08, d * 0.08, LEAF, false)];
const table: Draw = (w, d) => {
  const seats = w > d * 1.2 ? 2 : 1;
  const chair = Math.min(d * 0.24, w * 0.2);
  const spots = Array.from({ length: seats }, (_, i) => (w / seats) * (i + 0.5) - chair / 2);
  return [
    ...spots.flatMap((x) => [rect(x, 0, chair, chair, FABRIC, 6), rect(x, d - chair, chair, chair, FABRIC, 6)]),
    ...(seats === 2 ? [rect(0, d / 2 - chair / 2, chair, chair, FABRIC, 6), rect(w - chair, d / 2 - chair / 2, chair, chair, FABRIC, 6)] : []),
    rect(chair * 0.7, chair * 0.7, w - chair * 1.4, d - chair * 1.4, WOOD, 9), rect(chair, chair, w - chair * 2, d - chair * 2, '#C79E70', 6, false), oval(w / 2, d / 2, d * 0.08, d * 0.08, LEAF, false),
  ];
};
const cooking: Draw = (w, d) => [
  rect(0, 0, w, d, COUNTER, 3), rect(w * 0.36, d * 0.14, d * 0.95, d * 0.72, DARK, 5, false),
  ...[0.25, 0.7].flatMap((x) => [0.33, 0.68].map((y) => oval(w * 0.36 + d * 0.95 * x, d * y, d * 0.11, d * 0.11, '#8A8F99', false))),
];
const washing: Draw = (w, d) => [rect(0, 0, w, d, COUNTER, 3), rect(w * 0.4, d * 0.16, Math.min(w * 0.35, d * 1.2), d * 0.66, STEEL, 6), oval(w * 0.4 + Math.min(w * 0.35, d * 1.2) / 2, d * 0.2, 2.4, 2.4, DARK, false)];
const fridge: Draw = (w, d) => [rect(0, 0, w, d, STEEL), rect(w * 0.12, d * 0.88, w * 0.4, d * 0.06, DARK, 1, false)];
const toilet: Draw = (w, d) => [rect(0, 0, w, d * 0.3, WHITE), oval(w / 2, d * 0.62, w * 0.42, d * 0.36, WHITE)];
const basin: Draw = (w, d) => [rect(0, 0, w, d, '#EDEAE2', 5), oval(w / 2, d * 0.54, w * 0.32, d * 0.3, '#FFFFFF'), oval(w / 2, d * 0.14, 2.4, 2.4, DARK, false)];
const shower: Draw = (w, d) => [rect(0, 0, w, d, WATER, 5), rect(w * 0.08, d * 0.08, w * 0.84, d * 0.84, '#EDF7F4', 4, false), oval(w / 2, d / 2, 4, 4, DARK, false)];
const machine: Draw = (w, d) => [rect(0, 0, w, d, WHITE), oval(w / 2, d / 2, w * 0.3, w * 0.3, STEEL)];
const desk: Draw = (w, d) => [rect(0, 0, w, d * 0.6, WOOD), rect(w * 0.34, d * 0.1, w * 0.32, d * 0.1, DARK, 2, false), rect(w * 0.36, d * 0.62, w * 0.28, d * 0.38, FABRIC, 7)];
const seat: Draw = (w, d) => [rect(0, 0, w, d, FABRIC, 8), rect(w * 0.14, d * 0.2, w * 0.72, d * 0.66, CUSHION, 6)];
const plant: Draw = (w, d) => [oval(w / 2, d / 2, w * 0.32, d * 0.32, '#8A6A48', false), ...[[0.5, 0.22], [0.78, 0.5], [0.5, 0.78], [0.22, 0.5]].map(([x = 0, y = 0]) => oval(w * x, d * y, w * 0.2, d * 0.2, LEAF, false))];
const steps: Draw = (w, d) => Array.from({ length: 8 }, (_, i) => rect(0, (d / 8) * i, w, d / 8, i % 2 ? '#DDD7C9' : '#E9E5DB', 0));

/** Turns a piece so that its back is on the given wall. */
function turn(shapes: Shape[], side: Side, spot: Rect): Shape[] {
  const place = (x: number, y: number): [number, number] =>
    side === 'top' ? [spot.x + x, spot.y + y] : side === 'bottom' ? [spot.x + spot.w - x, spot.y + spot.h - y] : side === 'left' ? [spot.x + y, spot.y + spot.h - x] : [spot.x + spot.w - y, spot.y + x];
  const isTurned = side === 'left' || side === 'right';
  return shapes.map((shape): Shape => {
    if (shape.kind === 'oval') {
      const [x, y] = place(shape.x, shape.y);
      return { ...shape, x, y, rx: isTurned ? shape.ry : shape.rx, ry: isTurned ? shape.rx : shape.ry };
    }
    const [ax, ay] = place(shape.x, shape.y);
    const [bx, by] = place(shape.x + shape.w, shape.y + shape.h);
    return { ...shape, x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
  });
}

const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Puts the usual furniture of a room along its walls, away from its doors. What does not fit is left out. */
export function furnish(type: string, room: Rect, perMetre: number, doorways: Rect[]): Shape[] {
  const taken: Rect[] = doorways.filter((door) => meets(door, room));
  const shapes: Shape[] = [];

  /** Tries every wall, and on each wall its middle, its ends and the places between. */
  function against(draw: Draw, widthM: number, depthM: number, { sides = SIDES, spots = [0.5, 0, 1, 0.25, 0.75], least = 0.7 }: { sides?: Side[]; spots?: number[]; least?: number } = {}) {
    for (const size of [1, 0.85, least]) {
      const [w, d] = [widthM * perMetre * size, depthM * perMetre * Math.max(size, 0.85)];
      for (const side of sides) {
        const isUpright = side === 'left' || side === 'right';
        const [along, across] = isUpright ? [room.h, room.w] : [room.w, room.h];
        if (w > along || d > across * 0.86) continue;
        for (const spot of spots) {
          const start = (along - w) * spot;
          const place: Rect = isUpright ? { x: side === 'left' ? room.x : room.x + room.w - d, y: room.y + start, w: d, h: w } : { x: room.x + start, y: side === 'top' ? room.y : room.y + room.h - d, w, h: d };
          if (taken.some((other) => meets(place, other))) continue;
          taken.push({ x: place.x - GAP, y: place.y - GAP, w: place.w + GAP * 2, h: place.h + GAP * 2 });
          shapes.push(...turn(draw(w, d), side, place));
          return { side, place };
        }
      }
    }
    return undefined;
  }

  /** Puts a piece away from the walls: at the given place, or as near to it as it fits. */
  function inside(draw: Draw, wanted: Rect, isUpright: boolean, shifts = [0, -0.12, 0.12, -0.25, 0.25]) {
    for (const size of [1, 0.88, 0.76]) {
      const [w, h] = [wanted.w * size, wanted.h * size];
      if (w < 20 || h < 20) return;
      for (const across of shifts) {
        for (const along of shifts) {
          const [u, v] = isUpright ? [across, along] : [along, across];
          const spot: Rect = { x: wanted.x + (wanted.w - w) / 2 + u * wanted.w, y: wanted.y + (wanted.h - h) / 2 + v * wanted.h, w, h };
          const fits = spot.x >= room.x && spot.y >= room.y && spot.x + w <= room.x + room.w && spot.y + h <= room.y + room.h;
          if (!fits || taken.some((other) => meets(spot, other))) continue;
          taken.push(spot);
          shapes.push(...turn(isUpright ? draw(h, w) : draw(w, h), isUpright ? 'left' : 'top', spot));
          return;
        }
      }
    }
  }

  const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  const isTall = room.h > room.w;
  /** A table with chairs in the free end of a long room, or in the middle of a dining room. */
  const dine = (from: number, to: number) => {
    const area: Rect = isTall ? { x: room.x, y: room.y + room.h * from, w: room.w, h: room.h * (to - from) } : { x: room.x + room.w * from, y: room.y, w: room.w * (to - from), h: room.h };
    const [w, h] = [Math.min(area.w * 0.62, (isTall ? 1.5 : 2.1) * perMetre), Math.min(area.h * 0.72, (isTall ? 2.1 : 1.5) * perMetre)];
    inside(table, { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }, isTall);
  };

  switch (type) {
    case 'bedroom':
    case 'master_bedroom':
    case 'maid_room': {
      const isSmall = type === 'maid_room';
      const found = against(bed(COVERS[type] ?? '#E9DFCB'), isSmall ? 0.95 : 1.7, 2.05, { spots: [0.5, 0.35, 0.65, 0.2, 0.8, 0, 1] });
      if (found) {
        const { side, place } = found;
        const size = 0.42 * perMetre;
        const isUpright = side === 'left' || side === 'right';
        for (const end of [-1, 1]) {
          const spot: Rect = isUpright
            ? { x: side === 'left' ? room.x : room.x + room.w - size, y: end < 0 ? place.y - size - GAP * 2 : place.y + place.h + GAP * 2, w: size, h: size }
            : { x: end < 0 ? place.x - size - GAP * 2 : place.x + place.w + GAP * 2, y: side === 'top' ? room.y : room.y + room.h - size, w: size, h: size };
          const fits = isUpright ? spot.y >= room.y && spot.y + size <= room.y + room.h : spot.x >= room.x && spot.x + size <= room.x + room.w;
          if (fits) inside(stand, spot, isUpright, [0]);
        }
        const others = SIDES.filter((other) => other !== side && other !== opposite[side]);
        against(closet, isSmall ? 1.2 : 2.1, 0.55, { sides: [...others, opposite[side]], spots: [1, 0, 0.5], least: 0.5 });
        if (!isSmall) against(screen, 1.4, 0.3, { sides: [opposite[side]] });
      }
      break;
    }
    case 'reception':
    case 'living': {
      const long = Math.max(room.w, room.h) / Math.min(room.w, room.h);
      const hasTable = type === 'reception' && long > 1.45;
      const half = hasTable ? 0.58 : 1;
      const lounge: Rect = isTall ? { ...room, h: room.h * half } : { ...room, w: room.w * half };
      const [w, h] = [Math.min(lounge.w * 0.44, 2 * perMetre), Math.min(lounge.h * 0.44, 2 * perMetre)];
      const spots = isTall ? [half * 0.42, 0.2, 0.1, 0] : [0.5, 0.3, 0.7];
      const couch = against(sofa, 2.1, 0.88, { sides: isTall ? ['left', 'right'] : ['top', 'bottom'], spots: isTall ? spots : [half * 0.42, 0.2, 0.1, 0] });
      against(screen, 1.7, 0.35, { sides: couch ? [opposite[couch.side]] : SIDES, spots: [half * 0.42, 0.2, 0.1, 0] });
      inside(rug, { x: lounge.x + (lounge.w - w) / 2, y: lounge.y + (lounge.h - h) / 2, w, h }, isTall);
      against(seat, 0.8, 0.8, { sides: isTall ? ['top'] : ['left'], spots: [0.35, 0.6, 0.8] });
      against(seat, 0.8, 0.8, { sides: isTall ? ['top'] : ['left'], spots: [0.95, 0.8, 0.1] });
      against(plant, 0.55, 0.55, { spots: [0, 1] });
      if (hasTable) dine(half, 1);
      break;
    }
    case 'dining':
      dine(0, 1);
      against(closet, 1.4, 0.42, { spots: [0.5, 0, 1] });
      break;
    case 'kitchen': {
      const long = isTall ? room.h : room.w;
      const run = Math.max(1.4, (long / perMetre) * 0.72);
      const first = against(cooking, run, 0.6, { sides: isTall ? ['right', 'left', 'bottom', 'top'] : ['top', 'bottom', 'left', 'right'], spots: [0, 1, 0.5], least: 0.5 });
      against(washing, 1.5, 0.58, { sides: SIDES.filter((side) => side !== first?.side), spots: [0, 1, 0.5], least: 0.6 });
      against(fridge, 0.7, 0.68, { spots: [0, 1, 0.5] });
      break;
    }
    case 'bathroom':
      against(shower, 0.95, 0.95, { spots: [0, 1], least: 0.8 });
      against(basin, 0.75, 0.5, { spots: [0.5, 0, 1, 0.3, 0.7] });
      against(toilet, 0.42, 0.66, { spots: [0.5, 1, 0, 0.3, 0.7] });
      break;
    case 'toilet':
      against(toilet, 0.42, 0.66);
      against(basin, 0.6, 0.42, { spots: [0, 1, 0.5] });
      break;
    case 'dressing':
    case 'storage': {
      const long = ((isTall ? room.h : room.w) / perMetre) * 0.92;
      for (const side of isTall ? (['left', 'right'] as Side[]) : (['top', 'bottom'] as Side[])) against(closet, long, 0.45, { sides: [side], spots: [1, 0, 0.5], least: 0.45 });
      break;
    }
    case 'laundry':
      against(machine, 0.62, 0.62, { spots: [0, 1] });
      against(machine, 0.62, 0.62, { spots: [0.4, 0, 1] });
      break;
    case 'office':
      against(desk, 1.5, 1.1);
      against(closet, 1.4, 0.4, { spots: [0, 1, 0.5] });
      break;
    case 'terrace':
    case 'balcony':
    case 'garden':
    case 'roof':
      against(plant, 0.5, 0.5, { spots: [0] });
      against(plant, 0.5, 0.5, { spots: [1, 0.5] });
      against(seat, 0.62, 0.62, { spots: [0.3, 0.7] });
      against(seat, 0.62, 0.62, { spots: [0.7, 0.5, 0.3] });
      break;
    case 'stairs':
      inside(steps, room, !isTall, [0]);
      break;
    default:
      break;
  }
  return shapes;
}
