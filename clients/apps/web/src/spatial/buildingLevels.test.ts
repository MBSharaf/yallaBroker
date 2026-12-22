import { UnitStatus } from '@yallabroker/core';
import { expect, it } from 'vitest';
import { toBuildings, type BuildingUnit } from './buildingLevels';

const unit = (code: string, floor: string | null = null): BuildingUnit => ({ id: code, code, floor, status: UnitStatus.Available });
const codes = (units: BuildingUnit[]) => toBuildings(units).map((levels) => levels.map((level) => level.map((item) => item?.code ?? '-').join(' ')));

it('puts the units of one floor side by side, the lowest floor first', () => {
  expect(codes([unit('B-2', '2nd floor'), unit('A-1', '1'), unit('A-10', '1'), unit('A-2', '1')])).toEqual([['A-1 A-2 A-10', 'B-2 - -']]);
});

it('reads the floor from the unit code when nobody wrote it', () => {
  expect(codes([unit('A-1201'), unit('A-302'), unit('A-301')])).toEqual([['A-301 A-302 -', 'A-1201 - -']]);
});

it('still shows units without any floor', () => {
  expect(codes([unit('V-2'), unit('V-1'), unit('V-3'), unit('V-4')])).toEqual([['V-1 V-2 V-3', 'V-4 - -']]);
});

it('continues a wide floor on the next level and a tall project in a second building', () => {
  const wide = Array.from({ length: 9 }, (_, i) => unit(`C-${i + 1}`, '1'));
  expect(codes(wide)[0]).toHaveLength(2);
  const tall = Array.from({ length: 12 }, (_, i) => unit(`D-${i + 1}`, String(i + 1)));
  expect(toBuildings(tall).map((levels) => levels.length)).toEqual([9, 3]);
});

it('draws nothing for a project without units', () => {
  expect(toBuildings([])).toEqual([]);
});
