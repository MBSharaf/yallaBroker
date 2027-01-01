import { WALL, type FloorPlan, type Rect, type Shape } from '@yallabroker/core';
import { memo } from 'react';

const WALL_HEIGHT = 50;
const RAIL_HEIGHT = 16;
const FURNITURE_HEIGHT = 12;
const LAYERS = [2.4, 4.8, 7.2, 9.6];
const DARK = '#23262E';

const path = (rects: Rect[]) => rects.map(({ x, y, w, h }) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');

function Piece({ shape }: { shape: Shape }) {
  const line = shape.line ? { stroke: 'rgba(17,19,24,.16)', strokeWidth: 1 } : {};
  return shape.kind === 'rect' ? <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} fill={shape.fill} {...line} /> : <ellipse cx={shape.x} cy={shape.y} rx={shape.rx} ry={shape.ry} fill={shape.fill} {...line} />;
}

const Furniture = memo(function Furniture({ rooms }: Pick<FloorPlan, 'rooms'>) {
  return rooms.map(({ id, furniture }) => <g key={id} data-room={id}>{furniture.map((shape, i) => <Piece key={i} shape={shape} />)}</g>);
});

/** The four upright sides of a wall, a rail or a window. */
function Sides({ rect: { x, y, w, h }, height, front, side }: { rect: Rect; height: number; front: string; side: string }) {
  const up = `rotateX(-90deg) scaleY(calc(var(--h) * -1))`;
  const face = (left: number, top: number, length: number, isTurned: boolean, background: string) => (
    <div className="fp-side fp-deep" style={{ width: length, height, background, transform: `translate3d(${left}px,${top}px,0) ${isTurned ? 'rotateZ(90deg) ' : ''}${up}` }} />
  );
  return <>{face(x, y, w, false, front)}{face(x, y + h, w, false, front)}{face(x, y, h, true, side)}{face(x + w, y, h, true, side)}</>;
}

/** The plan as flat pictures at different heights. The camera turns all of them together. */
export const FloorScene = memo(function FloorScene({ plan, id }: { plan: FloorPlan; id: string }) {
  const { width, height, rooms, walls, glass, rails, swings } = plan;
  const size = { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': true };
  const at = (z: number) => ({ '--z': z }) as React.CSSProperties;
  const lift = (extra: string) => `fp-up ${extra}`;
  return (
    <>
      <svg {...size}>
        <defs>
          <pattern id={`${id}-wood`} width="96" height="36" patternUnits="userSpaceOnUse"><rect width="96" height="36" fill="#EBD9C0" /><rect width="96" height="12" fill="#E7D3B7" /><rect y="24" width="96" height="12" fill="#EEDDC6" /><path d="M0 0H96M0 12H96M0 24H96M30 0V12M74 12V24M14 24V36" stroke="#d3ba97" strokeWidth=".8" /></pattern>
          <pattern id={`${id}-tile`} width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#EAF1EF" /><path d="M0 0H24M0 0V24" stroke="#cfdcd8" /></pattern>
          <pattern id={`${id}-stone`} width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="#F1EEE6" /><path d="M0 0H44M0 0V44" stroke="#ddd7c9" /></pattern>
          <pattern id={`${id}-deck`} width="14" height="60" patternUnits="userSpaceOnUse"><rect width="14" height="60" fill="#D8C5A8" /><path d="M0 0V60" stroke="#bda684" strokeWidth="1.4" /></pattern>
          <pattern id={`${id}-grass`} width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#CFE6CF" /><circle cx="5" cy="6" r="1.4" fill="#a9d0ab" /><circle cx="15" cy="14" r="1.4" fill="#b9dabb" /></pattern>
          <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#111318" floodOpacity=".2" /></filter>
          <filter id={`${id}-ground`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16" /></filter>
        </defs>
        <g transform="translate(0 14)" opacity=".2" filter={`url(#${id}-ground)`}>{rooms.map((room) => <polygon key={room.id} points={room.outline.join(' ')} fill="#111318" stroke="#111318" strokeWidth={WALL} />)}</g>
        {rooms.map((room) => <polygon key={room.id} points={room.outline.join(' ')} fill="#E6D3B8" stroke="#E6D3B8" strokeWidth={WALL - 1} />)}
        {rooms.map((room) => (
          <g key={room.id} className="fp-room" data-room={room.id}>
            <polygon points={room.outline.join(' ')} fill={`url(#${id}-${room.floor})`} />
            <polygon className="fp-glow" points={room.outline.join(' ')} fill="#65FAC3" fillOpacity=".1" stroke="#1fbf86" strokeWidth={WALL + 6} />
          </g>
        ))}
        {swings.map((swing) => <path key={swing} d={swing} fill="none" stroke="#7d7566" strokeWidth="1.6" />)}
      </svg>
      {LAYERS.map((z) => <svg key={z} {...size} className={lift('fp-deep')} style={at(z)}><g style={{ filter: 'brightness(.8)' }}><Furniture rooms={rooms} /></g></svg>)}
      <svg {...size} className={lift('')} style={at(FURNITURE_HEIGHT)}><g filter={`url(#${id}-soft)`}><Furniture rooms={rooms} /></g></svg>
      <svg {...size} className={lift('')} style={at(RAIL_HEIGHT)}><path d={path(rails)} fill="#6b6f78" /></svg>
      <svg {...size} className={lift('')} style={at(WALL_HEIGHT)}>
        <path d={path(walls)} fill={DARK} />
        <path d={path(glass)} fill="#A9DCD0" />
        <path d={glass.map(({ x, y, w, h }) => (w > h ? `M${x} ${y + h / 2}h${w}` : `M${x + w / 2} ${y}v${h}`)).join('')} stroke={DARK} strokeWidth="1.6" />
      </svg>
      {walls.map((rect, i) => <Sides key={i} rect={rect} height={WALL_HEIGHT} front="linear-gradient(#4d525e,#666c79)" side="linear-gradient(#3d414b,#565b67)" />)}
      {rails.map((rect, i) => <Sides key={i} rect={rect} height={RAIL_HEIGHT} front="#7d828c" side="#6b6f78" />)}
      {glass.map((rect, i) => <Sides key={i} rect={rect} height={WALL_HEIGHT} front="rgba(143,207,192,.28)" side="rgba(143,207,192,.28)" />)}
    </>
  );
});
