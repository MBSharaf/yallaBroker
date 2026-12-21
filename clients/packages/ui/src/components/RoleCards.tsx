import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';

export interface RoleOption<Value extends string> {
  value: Value;
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface RoleCardsProps<Value extends string> {
  label: string;
  options: RoleOption<Value>[];
  value: Value;
  onValueChange: (value: Value) => void;
}

/** Pick-one cards. The chosen card takes the emerald glass surface. */
export function RoleCards<Value extends string>({
  label,
  options,
  value,
  onValueChange,
}: RoleCardsProps<Value>) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={onValueChange}
      className="grid gap-5 sm:grid-cols-2"
    >
      {options.map(({ value: option, title, description, icon: Icon }) => {
        const checked = option === value;
        return (
          <Radio.Root
            key={option}
            value={option}
            aria-label={title}
            className={cn(
              'flex cursor-pointer items-center gap-4 rounded-panel p-5 text-start transition-all',
              checked ? 'yb-glass-emerald' : 'yb-glass-card hover:bg-surface',
            )}
          >
            <span
              className={cn(
                'grid size-12 shrink-0 place-items-center rounded-2xl',
                checked ? 'bg-white/15 text-[#BEF9E3]' : 'bg-surface-muted text-ink-soft',
              )}
            >
              <Icon aria-hidden className="size-6" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">{title}</span>
              <span className={cn('block text-sm', checked ? 'text-[#BEF9E3]/90' : 'text-ink-soft')}>
                {description}
              </span>
            </span>
            <Radio.Indicator className="ms-auto">
              <Check aria-hidden className="size-5" />
            </Radio.Indicator>
          </Radio.Root>
        );
      })}
    </RadioGroup>
  );
}
