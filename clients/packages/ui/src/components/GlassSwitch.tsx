import { Switch } from '@base-ui/react/switch';
import type { ComponentProps } from 'react';

export type GlassSwitchProps = Omit<ComponentProps<typeof Switch.Root>, 'className' | 'children'>;

/** Monochrome tactile studio switch matching the reference Camera ON/OFF pills. */
export function GlassSwitch(props: GlassSwitchProps) {
  return (
    <Switch.Root
      className="flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full bg-[#D8DADF] p-1 transition-colors duration-200 data-checked:bg-[#111318] dark:bg-white/20 dark:data-checked:bg-[#BEF9E3] data-disabled:cursor-not-allowed data-disabled:opacity-60 motion-reduce:transition-none"
      {...props}
    >
      <Switch.Thumb className="size-5 rounded-full bg-white shadow-sm transition-transform duration-200 dark:data-checked:bg-[#002C14] motion-reduce:transition-none ltr:data-checked:translate-x-5 rtl:data-checked:-translate-x-5" />
    </Switch.Root>
  );
}
