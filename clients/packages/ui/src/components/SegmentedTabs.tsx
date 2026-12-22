import { Tabs } from '@base-ui/react/tabs';
import { cn } from '../lib/cn';

export interface SegmentedTabsProps<Value extends string> {
  label: string;
  options: { value: Value; label: string }[];
  className?: string;
}

/** Pill tabs. The chosen one is dark. */
export function SegmentedTabs<Value extends string>({
  label,
  options,
  className,
}: SegmentedTabsProps<Value>) {
  return (
    <Tabs.List
      aria-label={label}
      className={cn(
        'no-scrollbar relative flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--s-rim)]',
        className,
      )}
    >
      <Tabs.Indicator className="absolute top-1 bottom-1 left-(--active-tab-left) w-(--active-tab-width) rounded-full bg-(image:--s-btn) transition-all duration-300 ease-out motion-reduce:transition-none" />
      {options.map((option) => (
        <Tabs.Tab
          key={option.value}
          value={option.value}
          className="relative h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm font-medium text-ink-soft transition-colors hover:text-ink data-active:text-(--s-btn-ink)"
        >
          {option.label}
        </Tabs.Tab>
      ))}
    </Tabs.List>
  );
}
