import { ProjectType, UnitStatus } from '@yallabroker/core';
import { cn } from '@yallabroker/ui';
import { memo, useId, type KeyboardEvent, type ReactNode } from 'react';
import type { BuildingUnit, Level } from './buildingLevels';

type Point = readonly [x: number, depth: number, height: number];
type Fills = readonly [front: string, side: string, top: string];

/** How far one bay moves on the drawing along the front and along the side. */
const FRONT = [74, 19] as const;
const SIDE = [60, -25] as const;
const SLAB = 0.13;

interface Shape {
  floorHeight: number;
  rails: boolean;
  /** Each storey steps back, as on a seaside slope. */
  terraced: boolean;
}

const shapeOf = (projectType: number): Shape => ({
  floorHeight: projectType === ProjectType.Administrative || projectType === ProjectType.Commercial ? 64 : 56,
  rails: projectType !== ProjectType.Administrative && projectType !== ProjectType.Commercial,
  terraced: projectType === ProjectType.Coastal,
});

const GLASS: Record<number, string> = {
  [UnitStatus.Available]: 'available',
  [UnitStatus.Reserved]: 'reserved',
  [UnitStatus.Sold]: 'sold',
  [UnitStatus.Suspended]: 'paused',
};

const GRADIENTS: { id: string; diagonal?: boolean; level?: boolean; stops: [string, string, number?][] }[] = [
  { id: 'wall1', stops: [['0', '#FFFFFF'], ['1', '#E9ECF6']] },
  { id: 'wall2', stops: [['0', '#DADCE2'], ['1', '#BDC1CB']] },
  { id: 'available', diagonal: true, stops: [['0', '#F0FFF9'], ['.5', '#A6F1D7'], ['1', '#35B98F']] },
  { id: 'sold', stops: [['0', '#FFFFE6'], ['.5', '#F4EE8C'], ['1', '#D3C43E']] },
  { id: 'reserved', stops: [['0', '#B7ABFB'], ['1', '#6F5DE6']] },
  { id: 'paused', stops: [['0', '#8A90A0'], ['1', '#4B505E']] },
  { id: 'lobby', stops: [['0', '#FDFDFB'], ['1', '#D9DDE6']] },
  { id: 'shade', stops: [['0', '#111318', 0.4], ['1', '#111318', 0]] },
  { id: 'slab1', stops: [['0', '#FFFFFF'], ['1', '#DDDFE5']] },
  { id: 'slab2', stops: [['0', '#CFD2DA'], ['1', '#A9AEBA']] },
  { id: 'slab3', level: true, stops: [['0', '#FFFFFF'], ['1', '#EEF1F9']] },
  { id: 'rail', stops: [['0', '#FFFFFF', 0.5], ['1', '#BFE3F0', 0.22]] },
  { id: 'plate1', stops: [['0', '#F7F3EE'], ['1', '#D8D3D8']] },
  { id: 'plate2', stops: [['0', '#CDCDD2'], ['1', '#A6A8B0']] },
  { id: 'plate3', level: true, stops: [['0', '#FBF6EF'], ['1', '#EEE9EC']] },
  { id: 'lawn', level: true, stops: [['0', '#A9D3A4'], ['1', '#7DB98C']] },
  { id: 'pool', diagonal: true, stops: [['0', '#A8F3E0'], ['1', '#2FA9A0']] },
  { id: 'leaf1', stops: [['0', '#8FCB93'], ['1', '#3E8F70']] },
  { id: 'leaf2', stops: [['0', '#69B084'], ['1', '#2F7862']] },
];

interface BuildingProps {
  levels: Level[];
  projectType: number;
  /** Names the drawing for screen readers. Without it the drawing is decoration. */
  label?: string;
  selectedId?: string;
  /** Fades every unit of another status. */
  highlight?: number;
  unitLabel?: (unit: BuildingUnit) => string;
  onPick?: (unit: BuildingUnit) => void;
  onHover?: (unit: BuildingUnit | null, element: Element | null) => void;
  className?: string;
}

/** A glass building where every window is a real unit: lit when sold, green glass when available, blinds when reserved. */
export const Building = memo(function Building({
  levels,
  projectType,
  label,
  selectedId,
  highlight,
  unitLabel,
  onPick,
  onHover,
  className,
}: BuildingProps) {
  const id = useId().replace(/[^\w-]/g, '');
  const fill = (name: string) => `url(#${id}-${name})`;
  const { floorHeight, rails, terraced } = shapeOf(projectType);

  const at = ([x, depth, height]: Point): [number, number] => [
    x * FRONT[0] + depth * SIDE[0],
    x * FRONT[1] + depth * SIDE[1] - height * floorHeight,
  ];
  const text = (point: Point) => at(point).map((value) => value.toFixed(1)).join(',');
  const poly = (key: string, points: Point[], paint: string, props: { opacity?: number; pointerEvents?: 'none' } = {}) => (
    <polygon key={key} points={points.map(text).join(' ')} fill={paint} {...props} />
  );
  const box = (key: string, x: number, d: number, z: number, w: number, depth: number, h: number, [front, side, top]: Fills) => (
    <g key={key}>
      {poly('f', [[x, d, z], [x + w, d, z], [x + w, d, z + h], [x, d, z + h]], front)}
      {poly('s', [[x + w, d, z], [x + w, d + depth, z], [x + w, d + depth, z + h], [x + w, d, z + h]], side)}
      {poly('t', [[x, d, z + h], [x + w, d, z + h], [x + w, d + depth, z + h], [x, d + depth, z + h]], top)}
    </g>
  );
  const slab: Fills = [fill('slab1'), fill('slab2'), fill('slab3')];

  const bay = (key: string, unit: BuildingUnit | null | 'lobby', origin: Point, side: boolean, height: number) => {
    const [ox, oy] = at(origin);
    const [dx, dy] = side ? SIDE : FRONT;
    const real = unit !== null && unit !== 'lobby' ? unit : undefined;
    const live = real && onPick;
    const status = real?.status;
    const name = real && (unitLabel?.(real) ?? real.code);
    return (
      <g
        key={key}
        transform={`matrix(${dx / 100} ${dy / 100} 0 ${(height * floorHeight) / 70} ${ox.toFixed(1)} ${oy.toFixed(1)})`}
        className={cn('s-unit', real && real.id === selectedId && 'on', real && status === highlight && 'hit')}
        {...(live && {
          role: 'button',
          tabIndex: 0,
          'aria-label': name,
          'aria-pressed': real.id === selectedId,
          onClick: () => onPick(real),
          onKeyDown: (event: KeyboardEvent) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            onPick(real);
          },
        })}
        {...(real &&
          onHover && {
            onPointerEnter: (event) => event.pointerType !== 'touch' && onHover(real, event.currentTarget),
            onPointerLeave: () => onHover(null, null),
          })}
      >
        <rect width="100.6" height="70" fill={fill(side ? 'wall2' : 'wall1')} />
        {unit !== null && (
          <>
            <rect x="5" y="7" width="90" height="63" fill={fill(status === undefined ? 'lobby' : (GLASS[status] ?? 'paused'))} />
            {status === UnitStatus.Sold && (
              <>
                <path d="M22 7v13M22 20l-6 8h12z" stroke="#FFF6DF" strokeWidth="1.5" fill="#FFF8E6" opacity=".9" />
                <path d="M58 70V56q0-5 5-5h22q5 0 5 5v14z" fill="#4E480C" opacity=".42" />
              </>
            )}
            {status === UnitStatus.Available && (
              <>
                <polygon points="14,7 38,7 16,70 5,70 5,34" fill="#fff" opacity=".42" />
                <polygon points="50,7 58,7 36,70 28,70" fill="#fff" opacity=".3" />
              </>
            )}
            {status === UnitStatus.Reserved &&
              [8, 17, 26, 35, 44, 53, 62].map((y) => <rect key={y} x="5" y={y} width="90" height="5" fill="#fff" opacity=".5" />)}
            <path d="M36 7v63M66 7v63" stroke={side ? '#C6C9D1' : '#F4F6FC'} strokeWidth="2.4" />
            <rect x="5" y="7" width="90" height="17" fill={fill('shade')} />
          </>
        )}
        {side && <rect width="100.6" height="70" fill="#14171F" opacity=".17" />}
        <rect className="ring" width="100" height="70" />
      </g>
    );
  };

  const tree = (key: string, x: number, d: number, scale: number) => {
    const [tx, ty] = at([x, d, 0.1]);
    return (
      <g key={key} transform={`translate(${tx} ${ty}) scale(${scale})`}>
        <ellipse cx="6" cy="2" rx="20" ry="6" fill="#0A0C10" opacity=".16" />
        <path d="M0 0V-22" stroke="#7C5A45" strokeWidth="4" />
        <circle cx="-9" cy="-28" r="13" fill={fill('leaf2')} />
        <circle cx="10" cy="-30" r="14" fill={fill('leaf2')} />
        <circle cx="0" cy="-41" r="16" fill={fill('leaf1')} />
      </g>
    );
  };
  const shrub = (key: string, x: number, d: number, z: number) => {
    const [sx, sy] = at([x, d, z]);
    return (
      <g key={key} pointerEvents="none">
        <circle cx={sx} cy={sy - 4} r="7" fill={fill('leaf1')} />
        <circle cx={sx + 9} cy={sy - 2} r="5.5" fill={fill('leaf2')} />
      </g>
    );
  };

  const bays = levels[0]?.length ?? 6;
  const depth = Math.max(1, Math.floor(bays / 3));
  const width = Math.max(1, bays - depth);
  const step = (index: number) => (terraced ? index * 0.35 : 0);
  const maxDepth = depth + step(levels.length - 1);
  const ground = { x: -1.5, d: -1.55, w: width + 2.7, depth: maxDepth + 2.5 };
  const storeyBase = 1.01;
  const storey = 1 + SLAB;
  const roof = storeyBase + levels.length * storey;

  const drawn: ReactNode[] = levels.map((units, index) => {
    const d0 = step(index);
    const z = storeyBase + index * storey;
    const over = rails ? 0.2 : 0.06;
    const floor = z + SLAB;
    const end = width + over - 0.03;
    const front = d0 - over + 0.03;
    const rail = 0.34;
    return (
      <g key={index}>
        {box('slab', -over, d0 - over, z, width + over * 2, depth + over * 2, SLAB, slab)}
        {units.map((unit, k) =>
          k < width
            ? bay(`u${k}`, unit, [k, d0, floor + 1], false, 1)
            : bay(`u${k}`, unit, [width, d0 + k - width, floor + 1], true, 1),
        )}
        {rails && (
          <g pointerEvents="none">
            {poly('r1', [[-over, front, floor], [end, front, floor], [end, front, floor + rail], [-over, front, floor + rail]], fill('rail'))}
            {poly('r2', [[end, front, floor], [end, d0 + depth + over, floor], [end, d0 + depth + over, floor + rail], [end, front, floor + rail]], fill('rail'))}
            <polyline
              points={([[-over, front, floor + rail], [end, front, floor + rail], [end, d0 + depth + over, floor + rail]] as Point[]).map(text).join(' ')}
              fill="none"
              stroke="#fff"
              strokeWidth="1.8"
            />
          </g>
        )}
        {rails && shrub('green', index % 2 ? 0.4 : width - 0.8, d0 - over + 0.12, floor)}
      </g>
    );
  });

  const roofDepth = step(levels.length - 1);
  const corners = [
    at([ground.x, ground.d, -0.3]),
    at([ground.x + ground.w, ground.d, -0.3]),
    at([ground.x + ground.w, ground.d + ground.depth, 0]),
    at([0, roofDepth + depth, roof + 1]),
    at([width, roofDepth + depth, roof + 0.6]),
  ];
  const left = Math.min(...corners.map(([x]) => x)) - 20;
  const right = Math.max(...corners.map(([x]) => x)) + 20;
  const top = Math.min(...corners.map(([, y]) => y)) - 14;
  const bottom = Math.max(...corners.map(([, y]) => y)) + 30;

  return (
    <svg
      viewBox={[left, top, right - left, bottom - top].map((value) => value.toFixed(0)).join(' ')}
      className={cn('s-bld', highlight !== undefined && 'dim', className)}
      {...(label ? { role: onPick ? 'group' : 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <defs>
        {GRADIENTS.map(({ id: name, diagonal, level, stops }) => (
          <linearGradient key={name} id={`${id}-${name}`} x1="0" y1="0" x2={diagonal || level ? '1' : '0'} y2={level ? '0' : '1'}>
            {stops.map(([offset, color, opacity]) => (
              <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
            ))}
          </linearGradient>
        ))}
        <radialGradient id={`${id}-floor`}>
          <stop offset="0" stopColor="#111318" stopOpacity=".26" />
          <stop offset="1" stopColor="#111318" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={left + (right - left) * 0.52} cy={bottom - 34} rx={(right - left) * 0.47} ry="30" fill={fill('floor')} />
      {box('plate', ground.x, ground.d, -0.24, ground.w, ground.depth, 0.3, [fill('plate1'), fill('plate2'), fill('plate3')])}
      {poly('lawn1', [[ground.x + 0.15, ground.d + 0.15, 0.07], [ground.x + ground.w - 0.15, ground.d + 0.15, 0.07], [ground.x + ground.w - 0.15, ground.d + 0.62, 0.07], [ground.x + 0.15, ground.d + 0.62, 0.07]], fill('lawn'))}
      {poly('lawn2', [[width + 0.35, ground.d + 0.9, 0.07], [ground.x + ground.w - 0.15, ground.d + 0.9, 0.07], [ground.x + ground.w - 0.15, ground.d + ground.depth - 0.2, 0.07], [width + 0.35, ground.d + ground.depth - 0.2, 0.07]], fill('lawn'))}
      {poly('pool1', [[-1.05, -0.88, 0.07], [1.05, -0.88, 0.07], [1.05, -0.2, 0.07], [-1.05, -0.2, 0.07]], '#fff')}
      {poly('pool2', [[-0.97, -0.82, 0.08], [0.93, -0.82, 0.08], [0.93, -0.27, 0.08], [-0.97, -0.27, 0.08]], fill('pool'))}
      {tree('back', -1.1, maxDepth * 0.7, 0.95)}
      {Array.from({ length: width }, (_, i) => bay(`l${i}`, 'lobby', [i, 0, storeyBase], false, 0.95))}
      {Array.from({ length: depth }, (_, i) => bay(`m${i}`, 'lobby', [width, i, storeyBase], true, 0.95))}
      {drawn}
      {box('roof', -0.2, roofDepth - 0.2, roof, width + 0.4, depth + 0.4, 0.15, slab)}
      {box('lift', width * 0.15, roofDepth + depth * 0.28, roof + 0.15, width * 0.34, depth * 0.48, 0.5, [fill('wall1'), fill('wall2'), fill('slab3')])}
      {shrub('roof1', 0.1, roofDepth + 0.05, roof + 0.15)}
      {shrub('roof2', width - 0.25, roofDepth + 0.1, roof + 0.15)}
      {tree('right', width + 0.75, 0.2, 1.05)}
      {tree('front1', width * 0.55, -1.05, 0.72)}
      {tree('front2', width * 0.85, -1.12, 0.82)}
    </svg>
  );
});
