import { useTr } from './useTr';

/** Inquiries per day, Sunday to Saturday: answered by the AI agent, and passed to a person. */
const WEEK = [
  { id: 'sun', ai: 120, human: 8, en: 'Sun', ar: 'الأحد' },
  { id: 'mon', ai: 168, human: 12, en: 'Mon', ar: 'الاثنين' },
  { id: 'tue', ai: 142, human: 9, en: 'Tue', ar: 'الثلاثاء' },
  { id: 'wed', ai: 201, human: 17, en: 'Wed', ar: 'الأربعاء' },
  { id: 'thu', ai: 246, human: 14, en: 'Thu', ar: 'الخميس' },
  { id: 'fri', ai: 96, human: 5, en: 'Fri', ar: 'الجمعة' },
  { id: 'sat', ai: 184, human: 11, en: 'Sat', ar: 'السبت' },
] as const;
const MAX = 260;

export function VelocityChart() {
  const tr = useTr();
  const total = WEEK.reduce((sum, day) => sum + day.ai, 0);
  return (
    <figure className="mt-4">
      <figcaption className="flex flex-wrap gap-5 text-sm text-ink-soft">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-emerald-deep" />
          {tr('AI agent', 'المساعد الذكي')}
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-vip-gold" />
          {tr('Passed to a person', 'تم تحويلها لموظف')}
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={tr(`The AI agent answered ${total} inquiries this week`, `رد المساعد الذكي على ${total} استفسارًا هذا الأسبوع`)}
        className="mt-5 flex h-60 items-stretch gap-2 sm:gap-4"
      >
        {WEEK.map((day) => (
          <div key={day.id} className="flex flex-1 flex-col items-center gap-2">
            <span className="text-xs font-semibold tabular-nums">{day.ai + day.human}</span>
            <div className="flex w-full max-w-14 flex-1 flex-col justify-end gap-0.5">
              <span style={{ height: `${(day.human / MAX) * 100}%` }} className="rounded-t-md bg-vip-gold" />
              <span style={{ height: `${(day.ai / MAX) * 100}%` }} className="rounded-b-md bg-linear-to-t from-emerald-deep to-emerald-deep/80" />
            </div>
            <span className="text-xs text-ink-soft">{tr(day.en, day.ar)}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
