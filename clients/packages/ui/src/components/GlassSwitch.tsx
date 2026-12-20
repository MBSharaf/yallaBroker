import { Switch } from '@base-ui/react/switch';
import type { ComponentProps } from 'react';

export type GlassSwitchProps = Omit<ComponentProps<typeof Switch.Root>, 'className' | 'children'>;

/** On/off toggle. Give it an `aria-labelledby` or `aria-label`. */
export function GlassSwitch(props: GlassSwitchProps) {
  return (
    <Switch.Root
      className="flex h-8 w-14 shrink-0 cursor-pointer rounded-full bg-ink/45 p-1 transition-colors duration-200 data-checked:bg-emerald-deep data-disabled:cursor-not-allowed data-disabled:opacity-60 motion-reduce:transition-none"
      {...props}
    >
      <Switch.Thumb className="size-6 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none ltr:data-checked:translate-x-6 rtl:data-checked:-translate-x-6" />
    </Switch.Root>
  );
}
