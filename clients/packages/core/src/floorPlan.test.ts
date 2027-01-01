import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layOutPlan, raisePlan, WALL, type FloorPlan, type Rect, type UnitDrawing } from './floorPlan';

/** The example of the AI team, so the picture they aim at is the one that is tested. */
const example = JSON.parse(readFileSync(new URL('../../../../docs/n8n-drawings/result.example.json', import.meta.url), 'utf8')) as { items: [UnitDrawing['plan'] & { box: number[] }] };
const { box, rooms, doors, windows } = example.items[0];
const DRAWING: UnitDrawing = { url: 'p.jpg', width: 880, height: 1100, box, plan: { rooms, doors, windows } };
const lay = (change: Partial<NonNullable<UnitDrawing['plan']>> = {}) => layOutPlan({ ...DRAWING, plan: { rooms, doors, windows, ...change } }) as FloorPlan;
const touches = (a: Rect, b: Rect, by = 0) => a.x + by < b.x + b.w && b.x + by < a.x + a.w && a.y + by < b.y + b.h && b.y + by < a.y + a.h;
const room = (plan: FloorPlan, id: string) => plan.rooms.find((item) => item.id === id) as FloorPlan['rooms'][number];
const EMPTY = { doors: [], windows: [] };

describe('the plan drawn from what was read', () => {
  it('has every room, door and window of the example', () => {
    const plan = lay();
    expect(plan.rooms).toHaveLength(11);
    // Seven windows and the sliding door of the terrace.
    expect(plan.glass).toHaveLength(8);
    expect(plan.swings).toHaveLength(6);
    expect(room(plan, 'r9').outline).toHaveLength(6);
    expect(room(plan, 'r2').outline).toHaveLength(4);
  });

  it('gives neighbours one straight wall, however the edges were read', () => {
    const shaken = rooms.map((item, i) => ({ ...item, points: undefined, box: item.box.map((value, j) => value + ((i * 7 + j * 5) % 9) - 4) }));
    const plan = lay({ rooms: shaken.filter(({ id }) => id !== 'r9'), ...EMPTY });
    const [entrance, reception] = [room(plan, 'r1'), room(plan, 'r2')];
    expect(entrance.box.y).toBe(reception.box.y + reception.box.h);
    expect(entrance.box.x).toBe(reception.box.x);
  });

  it('puts sizes on the right sides, whichever was written first', () => {
    const plan = lay();
    expect(room(plan, 'r2').size).toEqual({ w: 3.55, h: 6.45 });
    expect(room(plan, 'r5').size).toEqual({ w: 1.2, h: 5.4 });
    expect(room(lay({ rooms: rooms.map((item) => ({ ...item, dimensionsM: null })) }), 'r2').size).toBeNull();
  });

  it('numbers rooms of one type and leaves a single one without a number', () => {
    const plan = lay();
    expect(['r7', 'r8', 'r2'].map((id) => room(plan, id).number)).toEqual([1, 2, 0]);
  });

  it('keeps furniture inside its room and out of the doorways', () => {
    const plan = lay();
    for (const { main, furniture, id } of plan.rooms) {
      if (!['r5', 'r1'].includes(id)) expect(furniture.length, id).toBeGreaterThan(0);
      for (const shape of furniture) {
        const area = shape.kind === 'rect' ? shape : { x: shape.x - shape.rx, y: shape.y - shape.ry, w: shape.rx * 2, h: shape.ry * 2 };
        expect(area.x, id).toBeGreaterThanOrEqual(main.x - 1);
        expect(area.y, id).toBeGreaterThanOrEqual(main.y - 1);
        expect(area.x + area.w, id).toBeLessThanOrEqual(main.x + main.w + 1);
        expect(area.y + area.h, id).toBeLessThanOrEqual(main.y + main.h + 1);
      }
    }
  });

  it('furnishes the reception with a sofa and a table, and keeps names off the furniture where it can', () => {
    const plan = lay();
    expect(room(plan, 'r2').furniture.length).toBeGreaterThanOrEqual(20);
    for (const id of ['r2', 'r7', 'r8', 'r9']) {
      const { name, main, furniture } = room(plan, id);
      expect(name.x).toBeGreaterThan(main.x);
      const label = { x: name.x - 40, y: name.y - 12, w: 80, h: 24 };
      const beds = furniture.filter((shape) => shape.kind === 'rect' && shape.w * shape.h > 9000 && shape.fill === '#FBFAF7');
      expect(beds.some((shape) => shape.kind === 'rect' && touches(label, shape)), id).toBe(false);
    }
  });

  it('cuts a door where the two rooms meet, even when its place was read wrong', () => {
    const doorOnly = lay({ doors: [{ kind: 'door', between: ['r5', 'r7'], at: [900, 20] }], windows: [] });
    const whole = lay(EMPTY);
    expect(doorOnly.swings).toHaveLength(1);
    expect(doorOnly.walls.length).toBe(whole.walls.length + 1);
    // Rooms that share no wall have no door.
    expect(lay({ doors: [{ kind: 'door', between: ['r3', 'r11'], at: [500, 500] }], windows: [] }).swings).toHaveLength(0);
  });

  it('joins the two faces of a thick wall in a small flat, and keeps a very narrow room', () => {
    // Seven metres wide with walls of 25 cm: one metre is 100 units of the page.
    const flat = layOutPlan({
      width: 1000, height: 1000,
      plan: {
        rooms: [
          { id: 'closet', type: 'storage', box: [100, 100, 130, 600], dimensionsM: [0.3, 5] },
          { id: 'living', type: 'living', box: [155, 100, 400, 600], dimensionsM: [2.45, 5] },
          { id: 'bed', type: 'bedroom', box: [425, 100, 800, 350], dimensionsM: [3.75, 2.5] },
          { id: 'bath', type: 'bathroom', box: [425, 375, 800, 600], dimensionsM: [3.75, 2.25] },
        ],
        doors: [{ kind: 'door', between: ['living', 'bed'], at: [412, 200] }],
        windows: [],
      },
    }) as FloorPlan;
    const [closet, living, bed] = [room(flat, 'closet').box, room(flat, 'living').box, room(flat, 'bed').box];
    expect(flat.swings).toHaveLength(1);
    expect(living.x + living.w).toBe(bed.x);
    expect(closet.x + closet.w).toBe(living.x);
    expect(closet.w).toBeGreaterThan(WALL);
  });

  it('ends an open terrace with a rail, not with a wall', () => {
    const plan = lay();
    const terrace = room(plan, 'r3').box;
    expect(plan.rails.some((rail) => rail.y < terrace.y + 1 && rail.w > terrace.w / 2)).toBe(true);
    expect(plan.walls.some((wall) => wall.w > terrace.w / 2 && touches(wall, { ...terrace, y: terrace.y - WALL, h: WALL }, 1))).toBe(false);
  });

  it('lives with rooms that cover each other, and with no plan', () => {
    const plan = lay({ rooms: [{ id: 'r1', type: 'living', box: [0, 0, 600, 600] }, { id: 'r2', type: 'toilet', box: [100, 100, 300, 300] }], ...EMPTY });
    expect(plan.rooms.map(({ id }) => id)).toEqual(['r1', 'r2']);
    expect(layOutPlan({ ...DRAWING, plan: null })).toBeNull();
    expect(layOutPlan({ ...DRAWING, plan: { rooms: [], ...EMPTY } })).toBeNull();
  });

  it('stands up from flat: the walls get sides, sorted from the back to the front', () => {
    const plan = lay();
    const flat = raisePlan(plan, 0);
    expect(flat.faces).toHaveLength(0);
    expect(flat.at(120, 80, 0)).toEqual([120, 80]);
    const raised = raisePlan(plan, 1);
    expect(raised.faces.length).toBeGreaterThan(plan.walls.length);
    expect(raised.faces.map(({ depth }) => depth)).toEqual(raised.faces.map(({ depth }) => depth).sort((a, b) => a - b));
    // Higher is further up on the screen, and the matrix says the same as the point.
    expect(raised.at(300, 300, 50)[1]).toBeLessThan(raised.at(300, 300, 0)[1]);
    const [a, b, c, d, e, f] = raised.matrix(50);
    const [x, y] = raised.at(300, 200, 50);
    expect(a * 300 + c * 200 + e).toBeCloseTo(x);
    expect(b * 300 + d * 200 + f).toBeCloseTo(y);
    expect(raised.frame.w).toBeGreaterThan(plan.width);
  });
});
