import { Tabs } from '@base-ui/react/tabs';
import { cn } from '../lib/cn';

export interface SegmentedTabsProps<Value extends string> {
  label: string;
  options: { value: Value; label: string }[];
  className?: string;
}

/** Spatial Luminous Mint pill tabs inspired by the "1 Flow / 2 Flow / Garage" reference switcher. */
export function SegmentedTabs<Value extends string>({
  label,
  options,
  className,
}: SegmentedTabsProps<Value>) {
  return (
    <Tabs.List
      aria-label={label}
      className={cn(
        'relative flex w-fit max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-surface/80 p-1.5 shadow-[0_6px_22px_-10px_rgba(17,19,24,0.08)] backdrop-blur-md border border-hairline',
        className,
      )}
    >
      <Tabs.Indicator className="spatial-pill-mint absolute top-1.5 bottom-1.5 left-(--active-tab-left) w-(--active-tab-width) rounded-full transition-all duration-300 ease-out motion-reduce:transition-none" />
      {options.map((option) => (
        <Tabs.Tab
          key={option.value}
          value={option.value}
          className="relative h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold text-ink-soft transition-colors hover:text-ink data-active:text-[#002C14]"
        >
          {option.label}
        </Tabs.Tab>
      ))}
    </Tabs.List>
  );
}
