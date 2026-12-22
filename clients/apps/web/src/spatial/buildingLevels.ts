import type { Unit } from '@yallabroker/core';

/** What the drawing needs to know about a unit. Marketplace units have the same fields. */
export type BuildingUnit = Pick<Unit, 'id' | 'code' | 'floor' | 'status'>;

/** One storey of the drawing. `null` is a plain wall where the storey has fewer units than the widest one. */
export type Level = (BuildingUnit | null)[];

const MAX_BAYS = 7;
const MAX_LEVELS = 9;

const byCode = (a: BuildingUnit, b: BuildingUnit) => a.code.localeCompare(b.code, 'en', { numeric: true });

function floorOf(unit: BuildingUnit) {
  const written = /-?\d+/.exec(unit.floor ?? '')?.[0];
  if (written !== undefined) return Number(written);
  if (/ground|أرضي|ارضي/i.test(unit.floor ?? '')) return 0;
  // Codes such as A-703 carry the floor: everything before the last two digits.
  const code = /(\d+)\D*$/.exec(unit.code)?.[1];
  return code && code.length >= 3 ? Number(code.slice(0, -2)) : null;
}

/**
 * Groups units into storeys, lowest first, and storeys into buildings of at most nine, so that a big project stays
 * readable. A storey with more than seven units continues on the next level.
 */
export function toBuildings(units: BuildingUnit[]): Level[][] {
  const floors = new Map<number, BuildingUnit[]>();
  const unknown: BuildingUnit[] = [];
  for (const unit of units) {
    const floor = floorOf(unit);
    if (floor === null) unknown.push(unit);
    else floors.set(floor, [...(floors.get(floor) ?? []), unit]);
  }
  const widest = Math.max(0, ...[...floors.values()].map((list) => list.length));
  const bays = Math.min(MAX_BAYS, Math.max(3, widest || Math.ceil(Math.sqrt(unknown.length * 1.5))));
  const storeys = [...floors.entries()].toSorted(([a], [b]) => a - b).map(([, list]) => list.toSorted(byCode));
  if (unknown.length > 0) storeys.push(unknown.toSorted(byCode));

  const levels = storeys.flatMap((list) =>
    Array.from({ length: Math.ceil(list.length / bays) }, (_, row): Level => {
      const part: Level = list.slice(row * bays, (row + 1) * bays);
      return [...part, ...Array<null>(bays - part.length).fill(null)];
    }),
  );
  return Array.from({ length: Math.ceil(levels.length / MAX_LEVELS) }, (_, index) =>
    levels.slice(index * MAX_LEVELS, (index + 1) * MAX_LEVELS),
  );
}
