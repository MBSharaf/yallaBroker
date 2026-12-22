import { GlassCard, StatusPill } from '@yallabroker/ui';
import { Check, Lock } from '@yallabroker/ui/icons';
import type { OnboardingCopy } from '@yallabroker/core/copy';

export function BenefitsCard({ copy }: { copy: OnboardingCopy['benefits'] }) {
  return (
    <aside>
      <GlassCard>
        <h2 className="text-xl font-semibold">{copy.title}</h2>
        <div className="mt-3">
          <StatusPill tone="gold">{copy.offer}</StatusPill>
        </div>
        <ul className="mt-6 flex flex-col gap-5">
          {copy.items.map(({ title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint-tint text-emerald-deep">
                <Check aria-hidden className="size-4" strokeWidth={2.5} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold">{title}</span>
                <span className="block text-sm text-ink-soft">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-6 flex items-start gap-3 border-t border-ink/10 pt-5 text-sm text-ink-soft">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
          {copy.privacy}
        </p>
      </GlassCard>
    </aside>
  );
}
