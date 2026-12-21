import { Tabs } from '@base-ui/react/tabs';
import { cn } from '../lib/cn';

export interface SegmentedTabsProps<Value extends string> {
  label: string;
  options: { value: Value; label: string }[];
  className?: string;
}

/** Pill-shaped tab list. Place it inside a Base UI `Tabs.Root`. */
export function SegmentedTabs<Value extends string>({
  label,
  options,
  className,
}: SegmentedTabsProps<Value>) {
  return (
    <Tabs.List
      aria-label={label}
      className={cn('relative flex w-fit max-w-full overflow-x-auto rounded-full bg-ink/6 p-1', className)}
    >
      <Tabs.Indicator className="yb-glass-emerald absolute top-1 bottom-1 left-(--active-tab-left) w-(--active-tab-width) rounded-full shadow-none transition-all duration-300 motion-reduce:transition-none" />
      {options.map((option) => (
        <Tabs.Tab
          key={option.value}
          value={option.value}
          className="relative h-10 shrink-0 cursor-pointer rounded-full px-5 text-[15px] font-semibold text-ink-soft transition-colors data-active:text-white"
        >
          {option.label}
        </Tabs.Tab>
      ))}
    </Tabs.List>
  );
}
