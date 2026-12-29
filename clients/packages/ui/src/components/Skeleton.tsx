import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export type SkeletonShape = 'list' | 'cards' | 'table' | 'thread' | 'page' | 'app';

const Bone = ({ className }: { className: string }) => <span className={cn('yb-skeleton block', className)} />;
const times = (count: number) => Array.from({ length: count }, (_, index) => index);

function Row() {
  return (
    <div className="flex items-center gap-3">
      <Bone className="size-10 shrink-0 rounded-full" />
      <div className="grid flex-1 gap-2">
        <Bone className="h-3.5 w-2/5 rounded-full" />
        <Bone className="h-3 w-4/5 rounded-full" />
      </div>
      <Bone className="h-7 w-16 shrink-0 rounded-full" />
    </div>
  );
}

function PhotoCard({ className }: { className?: string }) {
  return (
    <div className={cn('s-card grid gap-3 p-3!', className)}>
      <Bone className="h-44 rounded-[1.2rem]" />
      <Bone className="h-4 w-3/5 rounded-full" />
      <Bone className="h-3 w-2/5 rounded-full" />
      <div className="flex gap-2 pt-1">
        <Bone className="h-9 flex-1 rounded-full" />
        <Bone className="h-9 w-24 rounded-full" />
      </div>
    </div>
  );
}

const shapes = {
  list: () => <div className="grid gap-5 py-1">{times(4).map((row) => <Row key={row} />)}</div>,
  cards: () => (
    <div className="s-row s-g3">
      <PhotoCard />
      <PhotoCard />
      <PhotoCard className="max-md:hidden" />
    </div>
  ),
  table: () => (
    <div className="s-card grid gap-4">
      <Bone className="h-4 w-32 rounded-full" />
      {times(6).map((row) => (
        <div key={row} className="grid grid-cols-[1.4fr_1fr] gap-4 border-t border-hairline pt-4 md:grid-cols-[1.6fr_1fr_1fr_0.6fr]">
          <Bone className="h-3.5 w-4/5 rounded-full" />
          <Bone className="h-3.5 w-3/5 rounded-full" />
          <Bone className="h-3.5 w-2/3 rounded-full max-md:hidden" />
          <Bone className="h-6 rounded-full max-md:hidden" />
        </div>
      ))}
    </div>
  ),
  thread: () => (
    <div className="grid gap-3 py-3">
      <Bone className="h-14 w-3/5 justify-self-start rounded-[1.2rem]" />
      <Bone className="h-10 w-2/5 justify-self-end rounded-[1.2rem]" />
      <Bone className="h-20 w-2/3 justify-self-start rounded-[1.2rem]" />
      <Bone className="h-10 w-1/2 justify-self-end rounded-[1.2rem]" />
    </div>
  ),
  page: () => (
    <div className="s-row">
      <div className="s-card grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-4">
          <Bone className="h-3.5 w-28 rounded-full" />
          <Bone className="h-14 w-44 rounded-2xl" />
          <Bone className="h-3.5 w-3/5 rounded-full" />
          <div className="grid grid-cols-3 gap-2 pt-2">{times(3).map((box) => <Bone key={box} className="h-16 rounded-2xl" />)}</div>
        </div>
        <Bone className="h-56 rounded-[1.4rem] max-md:order-first" />
      </div>
      <div className="s-row s-g2">
        <div className="s-card grid gap-5">{times(3).map((row) => <Row key={row} />)}</div>
        <div className="s-card grid gap-5 max-md:hidden">{times(3).map((row) => <Row key={row} />)}</div>
      </div>
    </div>
  ),
  /** The whole portal, before it is known who came in. */
  app: () => (
    <div className="s-app">
      <div className="s-side">
        <Bone className="mb-4 h-10 w-36 rounded-2xl" />
        {times(7).map((row) => <Bone key={row} className="h-10 rounded-2xl" />)}
      </div>
      <div className="s-main">
        <div className="flex items-center justify-between py-1">
          <Bone className="h-8 w-48 rounded-full" />
          <Bone className="size-10 rounded-full" />
        </div>
        {shapes.page()}
      </div>
    </div>
  ),
} satisfies Record<SkeletonShape, () => ReactNode>;

/** The outline of what is coming, so nothing jumps when it arrives. */
export function Skeleton({ shape = 'list', label }: { shape?: SkeletonShape; label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="yb-bones">{shapes[shape]()}</div>
    </div>
  );
}
