import type { FloorPlan, PlanRoom } from '@yallabroker/core';

interface Pose {
  /** The point of the plan in the middle of the view. */
  x: number;
  y: number;
  zoom: number;
  tilt: number;
  spin: number;
  /** 0 for a flat plan, 1 for walls at their full height. */
  rise: number;
}

export interface CameraParts {
  view: HTMLElement;
  stage: HTMLElement;
  /** A name for every room, in the order of the plan. */
  names: (HTMLElement | null)[];
  width: HTMLElement;
  length: HTMLElement;
}

const PERSPECTIVE = 1700;
/** Room under the plan for the buttons that lie over it. */
const TOOLS = 56;
const NARROW = 640;
const CLOSEST = 2.6;
const PRESS = 7;
const KEYS: (keyof Pose)[] = ['x', 'y', 'zoom', 'tilt', 'spin', 'rise'];
/** How much one unit of each value moves the picture, to know when it is at rest. */
const WEIGHT: Pose = { x: 1, y: 1, zoom: 300, tilt: 4, spin: 4, rise: 300 };

/**
 * Moves the plan toward its goal a little in every frame, so that a new press can turn it at any moment.
 * It writes to the elements itself: sixty renders in a second would be too many for React.
 */
export class FloorCamera {
  private now: Pose;
  private goal: Pose;
  private room: PlanRoom | null = null;
  private isRaised = false;
  private frame = 0;
  private last = 0;
  private speed = 2.6;
  private readonly fingers = new Map<number, [number, number]>();
  private moved = 0;
  private pressed: string | null = null;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly watcher: ResizeObserver | undefined;
  private readonly events = new AbortController();

  constructor(
    private readonly plan: FloorPlan,
    private readonly parts: CameraParts,
    private readonly tell: { press: (roomId: string | null) => void; stray: (isAway: boolean) => void },
  ) {
    const middle = { x: plan.width / 2, y: plan.height / 2 };
    this.goal = { ...middle, zoom: 1, tilt: 0, spin: 0, rise: 0 };
    this.aim();
    // It opens lying on a table with its walls up, then turns to face the reader.
    this.now = this.still ? { ...this.goal } : { ...this.goal, zoom: this.goal.zoom * 0.7, tilt: 62, spin: -38, rise: 1 };
    this.listen();
    if (typeof ResizeObserver !== 'undefined') {
      this.watcher = new ResizeObserver(() => this.aim());
      this.watcher.observe(parts.view);
    }
    this.draw(performance.now());
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.watcher?.disconnect();
    this.events.abort();
  }

  show(room: PlanRoom | null, isRaised: boolean) {
    this.speed = 5;
    this.room = room;
    this.isRaised = isRaised;
    this.aim();
  }

  zoomBy(factor: number) {
    this.speed = 14;
    this.goal.zoom = Math.max(this.fit(this.plan.width, this.plan.height) * 0.8, Math.min(4, this.goal.zoom * factor));
    this.stray();
  }

  private get isNarrow() {
    return this.parts.view.clientWidth <= NARROW;
  }

  private fit(width: number, height: number) {
    const space = this.isNarrow ? 12 : 36;
    return Math.max(0.05, Math.min((this.parts.view.clientWidth - space) / width, (this.parts.view.clientHeight - space - TOOLS) / height));
  }

  private aim() {
    const { plan, room, isRaised, goal } = this;
    const spin = isRaised ? (this.isNarrow ? -16 : -28) : 0;
    const tilt = isRaised ? 50 : 0;
    if (room) {
      const { x, y, w, h } = room.box;
      Object.assign(goal, { x: x + w / 2, y: y + h / 2, zoom: Math.min(this.fit(w + 90, h + 90), CLOSEST) * (isRaised ? 0.92 : 1) });
    } else {
      const [cos, sin] = [Math.cos((spin * Math.PI) / 180), Math.abs(Math.sin((spin * Math.PI) / 180))];
      const [w, h] = isRaised ? [(plan.width * cos + plan.height * sin) * 1.1, (plan.height * cos + plan.width * sin) * 0.8] : [plan.width, plan.height];
      Object.assign(goal, { x: plan.width / 2, y: plan.height / 2, zoom: this.fit(w, h) });
    }
    Object.assign(goal, { tilt, spin, rise: isRaised ? 1 : 0 });
    this.parts.view.classList.toggle('is-near', room !== null);
    this.tell.stray(false);
    this.run();
  }

  private stray() {
    this.parts.view.classList.add('is-near');
    this.tell.stray(true);
    this.run();
  }

  private run() {
    if (this.frame !== 0) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((time) => this.draw(time));
  }

  private draw(time: number) {
    const seconds = Math.min(0.05, Math.max(0, time - this.last) / 1000);
    this.last = time;
    const share = this.still ? 1 : 1 - Math.exp(-this.speed * seconds);
    let far = 0;
    for (const key of KEYS) {
      const gap = this.goal[key] - this.now[key];
      this.now[key] += gap * share;
      far = Math.max(far, Math.abs(gap) * WEIGHT[key]);
    }
    if (far < 0.25) this.now = { ...this.goal };
    const { x, y, zoom, tilt, spin, rise } = this.now;
    const { stage, view } = this.parts;
    stage.style.transform = `translate(${view.clientWidth / 2}px,${(view.clientHeight - TOOLS) / 2}px) scale3d(${zoom},${zoom},${zoom}) rotateX(${tilt}deg) rotateZ(${spin}deg) translate(${-x}px,${-y}px)`;
    stage.style.setProperty('--h', rise.toFixed(4));
    stage.classList.toggle('fp-flat', rise < 0.01);
    this.place();
    this.frame = far < 0.25 ? 0 : requestAnimationFrame((next) => this.draw(next));
  }

  /** The same sum as the browser does for the picture, so that a name stays on its room in every view. */
  private project(x: number, y: number): [number, number] {
    const { now, parts: { view } } = this;
    const [spin, tilt] = [(now.spin * Math.PI) / 180, (now.tilt * Math.PI) / 180];
    const [dx, dy, z] = [x - now.x, y - now.y, 14 * now.rise];
    const [px, py] = [dx * Math.cos(spin) - dy * Math.sin(spin), dx * Math.sin(spin) + dy * Math.cos(spin)];
    const [sx, sy, sz] = [px * now.zoom, (py * Math.cos(tilt) - z * Math.sin(tilt)) * now.zoom, (py * Math.sin(tilt) + z * Math.cos(tilt)) * now.zoom];
    const near = PERSPECTIVE / (PERSPECTIVE - sz);
    const [ox, oy] = [view.clientWidth / 2, view.clientHeight / 2];
    return [ox + sx * near, oy + ((view.clientHeight - TOOLS) / 2 + sy - oy) * near];
  }

  private place() {
    const put = (tag: HTMLElement | null, x: number, y: number, isShown: boolean) => {
      if (!tag) return;
      const [left, top] = this.project(x, y);
      tag.style.transform = `translate(${left}px,${top}px) translate(-50%,-50%)`;
      tag.style.opacity = isShown ? '1' : '0';
    };
    const isTurning = this.now.tilt > 25 && !this.isRaised;
    this.plan.rooms.forEach(({ id, main, name }, i) => {
      const tag = this.parts.names[i] ?? null;
      const isWide = main.w * this.now.zoom > (tag?.offsetWidth ?? 0) * 0.86;
      put(tag, name.x, name.y, this.room ? this.room.id === id : !isTurning && isWide);
    });
    const { room } = this;
    const at = room?.main;
    put(this.parts.width, at ? at.x + at.w * 0.3 : 0, at ? at.y + at.h - 14 : 0, Boolean(room?.size));
    put(this.parts.length, at ? at.x + at.w - 14 : 0, at ? at.y + at.h * 0.3 : 0, Boolean(room?.size));
  }

  /** One finger moves, two fingers zoom, and a press without a move picks a room. */
  private listen() {
    const { view } = this.parts;
    const options = { signal: this.events.signal };
    view.addEventListener('pointerdown', (event) => {
      const target = event.target as Element;
      if (target.closest('button')) return;
      this.fingers.set(event.pointerId, [event.clientX, event.clientY]);
      if (this.fingers.size === 1) {
        this.moved = 0;
        this.pressed = target.closest<SVGElement>('.fp-room')?.dataset.room ?? null;
      }
      if (event.pointerType === 'mouse' || this.fingers.size === 2) view.setPointerCapture(event.pointerId);
    }, options);
    view.addEventListener('pointermove', (event) => this.move(event), options);
    const lift = (event: PointerEvent) => {
      if (!this.fingers.delete(event.pointerId) || this.fingers.size > 0) return;
      view.classList.remove('is-dragged');
      if (this.moved < PRESS && event.type === 'pointerup') this.tell.press(this.pressed);
    };
    view.addEventListener('pointerup', lift, options);
    view.addEventListener('pointercancel', lift, options);
    // Only with Ctrl, as on a map inside a page: a plain wheel must still scroll the page.
    view.addEventListener('wheel', (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      this.zoomBy(Math.exp(-event.deltaY * 0.004));
    }, { ...options, passive: false });
  }

  private move(event: PointerEvent) {
    const old = this.fingers.get(event.pointerId);
    if (!old) return;
    const span = () => { const [a = [0, 0], b = [0, 0]] = [...this.fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const before = this.fingers.size === 2 ? span() : 0;
    const [dx, dy] = [event.clientX - old[0], event.clientY - old[1]];
    this.moved += Math.hypot(dx, dy);
    this.fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (this.moved < PRESS) return;
    this.parts.view.classList.add('is-dragged');
    this.speed = 18;
    if (before > 0) this.zoomBy(span() / before);
    const back = (-this.now.spin * Math.PI) / 180;
    const [ux, uy] = [dx / this.now.zoom / this.fingers.size, dy / this.now.zoom / Math.cos((this.now.tilt * Math.PI) / 180) / this.fingers.size];
    const keep = (value: number, most: number) => Math.max(0, Math.min(most, value));
    this.goal.x = keep(this.goal.x - (ux * Math.cos(back) - uy * Math.sin(back)), this.plan.width);
    this.goal.y = keep(this.goal.y - (ux * Math.sin(back) + uy * Math.cos(back)), this.plan.height);
    this.stray();
  }
}
