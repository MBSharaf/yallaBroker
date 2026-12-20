import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { clsx } from 'clsx';
import { Check, type LucideIcon } from 'lucide-react';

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
            className={clsx(
              'flex cursor-pointer items-center gap-4 rounded-panel p-5 text-start',
              checked ? 'yb-glass-emerald' : 'yb-glass-card hover:bg-white',
            )}
          >
            <span
              className={clsx(
                'grid size-12 shrink-0 place-items-center rounded-input',
                checked ? 'bg-white/15' : 'bg-ink/5 text-ink-soft',
              )}
            >
              <Icon aria-hidden className="size-6" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">{title}</span>
              <span className={clsx('block text-sm', checked ? 'text-mint-tint' : 'text-ink-soft')}>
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
