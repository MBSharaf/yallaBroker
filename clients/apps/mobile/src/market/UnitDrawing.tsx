import { FURNITURE_HEIGHT, layOutPlan, RAIL_HEIGHT, raisePlan, resolveUrl, WALL, WALL_HEIGHT, type Face, type FloorPlan, type Matrix, type MasterPlan, type PlanRoom, type Rect, type Shape, type UnitDrawing } from '@yallabroker/core';
import { floorPlanCopy, roomName, roomNumbers } from '@yallabroker/core/copy';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Svg, { Defs, Ellipse, G, Line, Path, Pattern, Polygon, Rect as Box } from 'react-native-svg';
import { useLocale } from '../session/locale';
import { Card } from '../ui/Card';
import { Facts } from '../ui/Facts';
import { colors, radius } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { PlanHands, type Held } from './planHands';
import { useGlide } from './useGlide';

const HEIGHT = 420;
const STEP_MS = 2400;
const CLOSEST = 2.6;
/** The narrowest frame of an original, or a tall one would be thousands of points high. */
const NARROWEST = 0.45;
const FILL: Record<Face['kind'], string> = { front: '#5A5F6B', side: '#474B56', glass: 'rgba(143,207,192,0.45)', rail: '#7D828C' };
/** As text, the only form that the phone and the browser both draw. */
const turn = (matrix: Matrix) => `matrix(${matrix.join(' ')})`;
const path = (rects: Rect[]) => rects.map(({ x, y, w, h }) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');

/** The drawing of a unit: rooms to press when it was read well, and the original beside it when this reader may see the page. */
export function UnitDrawingCard({ drawing }: { drawing: UnitDrawing }) {
  const { locale } = useLocale();
  const t = floorPlanCopy[locale];
  const { url, plan: read, width, height } = drawing;
  // Every answer of the server has a new address for the same page. The plan must not start again for that.
  const plan = useMemo(() => layOutPlan({ plan: read, width, height }), [read, width, height]);
  const [isOriginal, setIsOriginal] = useState(false);
  const shown = isOriginal && url ? null : plan;
  if (!plan && !url) return null;
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Txt look="heading">{t.title}</Txt>
        {plan && url && <View style={{ flexDirection: 'row', gap: 6 }}><Chip label={t.drawn} isOn={!isOriginal} onPress={() => setIsOriginal(false)} /><Chip label={t.original} isOn={isOriginal} onPress={() => setIsOriginal(true)} /></View>}
      </View>
      {shown && <FloorPlanView plan={shown} />}
      {!shown && url && <OriginalDrawing url={url} drawing={drawing} />}
      {shown && <Txt look="small" color={colors.slate600}>{t.note}</Txt>}
    </Card>
  );
}

function Chip({ label, isOn, onPress }: { label: string; isOn: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: isOn }} onPress={onPress} style={[styles.chip, isOn && { backgroundColor: colors.slate900 }]}>
      <Txt look="small" bold color={isOn ? colors.white : colors.slate900}>{label}</Txt>
    </Pressable>
  );
}

/** The part of the page that shows this unit, as the developer drew it. A press opens the whole page, where it can be enlarged. */
function OriginalDrawing({ url, drawing: { width, height, box: [x1 = 0, y1 = 0, x2 = 1000, y2 = 1000] } }: { url: string; drawing: UnitDrawing }) {
  const { locale } = useLocale();
  const [w, h] = [(x2 - x1) / 1000, (y2 - y1) / 1000];
  const shape = (w * width) / (h * height);
  const frame = Math.max(NARROWEST, shape);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={floorPlanCopy[locale].originalAlt} onPress={() => void Linking.openURL(resolveUrl(url))} style={[styles.view, DRAWN, { height: undefined, aspectRatio: frame, backgroundColor: colors.white }]}>
      <View style={{ width: `${(100 * shape) / frame}%`, height: '100%', alignSelf: 'center', overflow: 'hidden' }}>
        <Image source={{ uri: resolveUrl(url) }} resizeMode="stretch" style={{ position: 'absolute', width: `${100 / w}%`, height: `${100 / h}%`, left: `${-x1 / 10 / w}%`, top: `${-y1 / 10 / h}%` }} />
      </View>
    </Pressable>
  );
}

const Piece = ({ shape }: { shape: Shape }) => {
  const line = shape.line ? { stroke: 'rgba(17,19,24,0.16)', strokeWidth: 1 } : {};
  return shape.kind === 'rect' ? <Box x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} fill={shape.fill} {...line} /> : <Ellipse cx={shape.x} cy={shape.y} rx={shape.rx} ry={shape.ry} fill={shape.fill} {...line} />;
};
const Pieces = memo(function Pieces({ room }: { room: PlanRoom }) {
  return room.furniture.map((shape, i) => <Piece key={i} shape={shape} />);
});

const Patterns = memo(function Patterns() {
  return (
    <Defs>
      <Pattern id="fp-wood" width={96} height={24} patternUnits="userSpaceOnUse"><Box width={96} height={24} fill="#EBD9C0" /><Box width={96} height={12} fill="#E7D3B7" /><Path d="M0 0H96M0 12H96M30 0V12M74 12V24" stroke="#d3ba97" strokeWidth={0.8} /></Pattern>
      <Pattern id="fp-tile" width={24} height={24} patternUnits="userSpaceOnUse"><Box width={24} height={24} fill="#EAF1EF" /><Path d="M0 0H24M0 0V24" stroke="#cfdcd8" strokeWidth={1} /></Pattern>
      <Pattern id="fp-stone" width={44} height={44} patternUnits="userSpaceOnUse"><Box width={44} height={44} fill="#F1EEE6" /><Path d="M0 0H44M0 0V44" stroke="#ddd7c9" strokeWidth={1} /></Pattern>
      <Pattern id="fp-deck" width={14} height={60} patternUnits="userSpaceOnUse"><Box width={14} height={60} fill="#D8C5A8" /><Path d="M0 0V60" stroke="#bda684" strokeWidth={1.4} /></Pattern>
      <Pattern id="fp-grass" width={20} height={20} patternUnits="userSpaceOnUse"><Box width={20} height={20} fill="#CFE6CF" /></Pattern>
    </Defs>
  );
});

function FloorPlanView({ plan }: { plan: FloorPlan }) {
  const { locale } = useLocale();
  const t = floorPlanCopy[locale];
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState<string>();
  const [isRaised, setIsRaised] = useState(false);
  const [stop, setStop] = useState<number>();
  /** Where fingers moved the view to. A press on a room or a button lets go of it. */
  const [held, setHeld] = useState<Held>();
  const list = useRef<ScrollViewInstance>(null);
  const places = useRef(new Map<string, number>());
  // The tour chooses for the reader while it goes on.
  const picked = stop === undefined ? chosen : plan.rooms[stop]?.id;
  const room = plan.rooms.find(({ id }) => id === picked);
  const numbers = room && roomNumbers(room);

  const pick = (id?: string) => {
    setStop(undefined);
    setHeld(undefined);
    setChosen(picked === id ? undefined : id);
  };

  // The tour goes through all rooms, then shows the whole plan again.
  useEffect(() => {
    if (stop === undefined) return undefined;
    const timer = setTimeout(() => setStop(stop + 1 < plan.rooms.length ? stop + 1 : undefined), STEP_MS);
    return () => clearTimeout(timer);
  }, [plan, stop]);

  useEffect(() => {
    const x = picked === undefined ? 0 : places.current.get(picked);
    if (x !== undefined) list.current?.scrollTo({ x: Math.max(0, x - width / 3), animated: true });
  }, [picked, width]);

  const goal = useMemo(() => {
    const view = raisePlan(plan, isRaised ? 1 : 0);
    const fit = Math.min(width / view.frame.w, HEIGHT / view.frame.h) * 0.96;
    if (!room) return { x: view.frame.x + view.frame.w / 2, y: view.frame.y + view.frame.h / 2, zoom: fit };
    const { x, y, w, h } = room.box;
    const [mx, my] = view.at(x + w / 2, y + h / 2, 0);
    return { x: mx, y: my, zoom: Math.min(width / (w + 110), HEIGHT / (h + 110), CLOSEST * fit * 1.4) };
  }, [plan, room, isRaised, width]);
  const aim = held ?? goal;
  const isReady = width > 0;
  const [x = 0, y = 0, zoom = 1, rise = 0] = useGlide([aim.x, aim.y, isReady ? aim.zoom : 1, isRaised ? 1 : 0]);
  const view = useMemo(() => raisePlan(plan, rise), [plan, rise]);
  const frame = { x: x - width / 2 / zoom, y: y - HEIGHT / 2 / zoom, w: width / zoom, h: HEIGHT / zoom };

  const [hands] = useState(() => new PlanHands((change) => {
    setStop(undefined);
    setHeld(change);
  }));
  const isNear = room !== undefined || held !== undefined;
  useEffect(() => hands.follow({ x, y, zoom, fit: goal.zoom, isNear }), [hands, x, y, zoom, goal.zoom, isNear]);

  const fade = (id: string) => (picked === undefined || picked === id ? 1 : 0.25);
  const layers = [
    ...view.faces.map((face, i) => ({ depth: face.depth, node: <Polygon key={`f${i}`} points={face.points.join(' ')} fill={FILL[face.kind]} /> })),
    ...plan.rooms.map((item) => {
      const { main } = item;
      return { depth: view.depthOf(main.x + main.w / 2, main.y + main.h / 2), node: <G key={item.id} transform={turn(view.matrix(FURNITURE_HEIGHT))} opacity={fade(item.id)} pointerEvents="none"><Pieces room={item} /></G> };
    }),
  ].sort((a, b) => a.depth - b.depth);
  const put = (px: number, py: number) => { const [sx, sy] = view.at(px, py, 14); return { left: (sx - frame.x) * zoom, top: (sy - frame.y) * zoom }; };

  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.view, DRAWN]} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} accessibilityLabel={t.label} {...hands.handlers}>
        {isReady && (
          <Svg width={width} height={HEIGHT} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}>
            <Patterns />
            <G transform={turn(view.matrix(0))}>
              {plan.rooms.map((item) => <Polygon key={item.id} points={item.outline.join(' ')} fill="#E6D3B8" stroke="#E6D3B8" strokeWidth={WALL - 1} />)}
              {plan.rooms.map((item) => (
                <Polygon key={item.id} points={item.outline.join(' ')} fill={`url(#fp-${item.floor})`} stroke={item.id === picked ? '#1fbf86' : 'none'} strokeWidth={item.id === picked ? WALL + 6 : 0} onPress={() => pick(item.id)} />
              ))}
              {plan.swings.map((swing) => <Path key={swing} d={swing} fill="none" stroke="#7d7566" strokeWidth={1.6} pointerEvents="none" />)}
            </G>
            {layers.map(({ node }) => node)}
            <G transform={turn(view.matrix(RAIL_HEIGHT))} pointerEvents="none"><Path d={path(plan.rails)} fill="#6b6f78" /></G>
            <G transform={turn(view.matrix(WALL_HEIGHT))} pointerEvents="none">
              <Path d={path(plan.walls)} fill="#23262E" />
              <Path d={path(plan.glass)} fill="#A9DCD0" />
              {plan.glass.map((pane, i) => (pane.w > pane.h
                ? <Line key={i} x1={pane.x} x2={pane.x + pane.w} y1={pane.y + pane.h / 2} y2={pane.y + pane.h / 2} stroke="#23262E" strokeWidth={1.6} />
                : <Line key={i} y1={pane.y} y2={pane.y + pane.h} x1={pane.x + pane.w / 2} x2={pane.x + pane.w / 2} stroke="#23262E" strokeWidth={1.6} />))}
            </G>
          </Svg>
        )}
        {isReady && plan.rooms.map((item) => (
          (picked === undefined ? item.main.w * zoom > 56 : picked === item.id) && <Tag key={item.id} label={roomName(item, locale)} {...put(item.name.x, item.name.y)} />
        ))}
        {isReady && room && numbers && (
          <>
            <Tag isSize label={`${numbers.width} m`} {...put(room.main.x + room.main.w * 0.3, room.main.y + room.main.h - 12)} />
            <Tag isSize label={`${numbers.length} m`} {...put(room.main.x + room.main.w - 12, room.main.y + room.main.h * 0.3)} />
          </>
        )}
        {(room || held) && <View style={styles.back}><Chip label={t.whole} isOn={false} onPress={() => pick(undefined)} /></View>}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label={stop === undefined ? t.tour : t.stop} isOn onPress={() => { setHeld(undefined); setChosen(undefined); setStop(stop === undefined ? 0 : undefined); }} />
        <Chip label={t.raised} isOn={isRaised} onPress={() => { setHeld(undefined); setIsRaised((now) => !now); }} />
      </View>
      <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        <Txt bold>{room ? roomName(room, locale) : t.pressRoom}</Txt>
        {!room && <Txt look="small" color={colors.slate600}>{t.pressText}</Txt>}
        {room && !numbers && <Txt look="small" color={colors.slate600}>{t.noSize}</Txt>}
        {numbers && <Facts items={[{ label: t.width, value: `${numbers.width} ${t.metre}` }, { label: t.length, value: `${numbers.length} ${t.metre}` }, { label: t.area, value: `${numbers.area} ${t.squareMetre}` }]} />}
      </View>
      <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {plan.rooms.map((item) => (
          <View key={item.id} onLayout={({ nativeEvent }) => places.current.set(item.id, nativeEvent.layout.x)}>
            <Chip label={roomName(item, locale)} isOn={item.id === picked} onPress={() => pick(item.id)} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** A name that stays on its place. It is centred by its own size, which is known only after it is laid out. */
function Tag({ label, left, top, isSize = false }: { label: string; left: number; top: number; isSize?: boolean }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View pointerEvents="none" onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })} style={[styles.tag, isSize && { backgroundColor: colors.slate900 }, { left: left - size.width / 2, top: top - size.height / 2, opacity: size.width > 0 ? 1 : 0 }]}>
      <Txt code={isSize} look="small" bold color={isSize ? colors.white : colors.slate900}>{label}</Txt>
    </View>
  );
}

/** The map of the project, with a mark on the building of this unit. */
export function MasterPlanCard({ masterPlan: { url, width, height, x, y }, building }: { masterPlan: MasterPlan; building?: string | null }) {
  const { locale } = useLocale();
  const t = floorPlanCopy[locale];
  const isMarked = x !== null && y !== null;
  return (
    <Card>
      <Txt look="heading">{t.mapTitle}</Txt>
      {isMarked && building && <Txt look="small" bold>{t.mapHere(building)}</Txt>}
      <View style={[styles.view, DRAWN, { height: undefined, aspectRatio: width / height }]}>
        <Image source={{ uri: resolveUrl(url) }} accessibilityLabel={t.mapAlt} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
        {isMarked && <View style={[styles.pin, { left: `${x / 10}%`, top: `${y / 10}%` }]} />}
      </View>
    </Card>
  );
}

/** A drawing keeps its left and right in Arabic too. Outside the style sheet, where a browser refuses it. */
const DRAWN = { direction: 'ltr' } as const;
const styles = StyleSheet.create({
  // Positions are counted from the left in both languages, as the drawing itself is.
  view: { width: '100%', height: HEIGHT, borderRadius: radius.panel, overflow: 'hidden', backgroundColor: '#F7F5EF', borderWidth: 1, borderColor: 'rgba(17,19,24,0.1)' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: radius.button, backgroundColor: 'rgba(17,19,24,0.07)' },
  back: { position: 'absolute', top: 10, right: 10, borderRadius: radius.button, backgroundColor: colors.white },
  tag: { position: 'absolute', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.button, backgroundColor: 'rgba(255,255,255,0.93)' },
  pin: { position: 'absolute', width: 20, height: 20, marginLeft: -10, marginTop: -10, borderRadius: radius.button, borderWidth: 3, borderColor: colors.slate900, backgroundColor: colors.emeraldAccent },
});
