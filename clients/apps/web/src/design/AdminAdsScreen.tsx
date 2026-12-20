import { GlassButton, GlassCard, Modal, RoleCards, StatCard, StatusPill, useLocale } from '@yallabroker/ui';
import { BadgeCheck, Banknote, Clock, Plus, Building2 } from 'lucide-react';
import { useState } from 'react';
import { PROJECTS } from './sample';
import { useTr } from './useTr';

const DAY_MS = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 11, 20);
const DAYS = Array.from({ length: 7 }, (_, index) => FIRST_DAY + index * DAY_MS);

/** The calendar is a map from day to one project, so a second ad on a day cannot exist. */
export function AdminAdsScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const [booked, setBooked] = useState<Record<number, string>>({
    [FIRST_DAY]: 'zayed-heights',
    [FIRST_DAY + 2 * DAY_MS]: 'coast-north',
  });
  const [choosingDay, setChoosingDay] = useState<number>();
  const [projectId, setProjectId] = useState('palm-east');
  const date = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-3">
        <StatCard hero icon={Banknote} label={tr('Monthly Recurring Revenue', 'الإيراد الشهري المتكرر')} value="412,500" note={tr('EGP · +28% this month', 'ج.م · ‎+28% هذا الشهر')} />
        <StatCard icon={BadgeCheck} label={tr('Verified Companies', 'الشركات الموثقة')} value="46" note={tr('14 developers · 32 brokerages', '14 تطوير · 32 تسويق')} />
        <StatCard icon={Clock} label={tr('Pending KYC Reviews', 'طلبات في الانتظار')} value="4" note={tr('Average review: 6 hours', 'متوسط المراجعة: 6 ساعات')} />
      </div>
      <GlassCard>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{tr('Launch Boost Calendar', 'جدول إعلانات Launch Boost')}</h2>
          <StatusPill tone="gold">{tr('Max 1 slot / day', 'إعلان واحد كحد أقصى يوميًا')}</StatusPill>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {DAYS.map((day) => {
            const project = PROJECTS.find((item) => item.id === booked[day]);
            const label = date.format(day);
            return (
              <li
                key={day}
                className={`flex min-h-36 flex-col gap-2 rounded-panel border p-4 ${project ? 'border-ink/10 bg-white' : 'border-dashed border-emerald-deep/30 bg-mint-tint/25'}`}
              >
                <span className="text-sm text-ink-soft">{label}</span>
                {project ? (
                  <>
                    <span className="font-bold">{project.name[locale]}</span>
                    <span className="mt-auto">
                      {day === FIRST_DAY ? (
                        <StatusPill tone="success" dot>{tr('Live', 'يعمل الآن')}</StatusPill>
                      ) : (
                        <StatusPill>{tr('Scheduled', 'مجدول')}</StatusPill>
                      )}
                    </span>
                  </>
                ) : (
                  <GlassButton variant="glass" size="sm" className="mt-auto self-start" aria-label={`${tr('Available Slot', 'يوم متاح')}: ${label}`} onClick={() => setChoosingDay(day)}>
                    <Plus aria-hidden className="size-4" />
                    {tr('Available Slot', 'يوم متاح')}
                  </GlassButton>
                )}
              </li>
            );
          })}
        </ul>
      </GlassCard>
      {choosingDay !== undefined && (
        <Modal open onClose={() => setChoosingDay(undefined)} closeLabel={tr('Close', 'إغلاق')} title={`${tr('Book', 'حجز')} ${date.format(choosingDay)}`}>
          <div className="flex flex-col gap-5">
            <RoleCards
              label={tr('Project', 'المشروع')}
              value={projectId}
              onValueChange={setProjectId}
              // Projects in early access are private, so they cannot be advertised.
              options={PROJECTS.filter((project) => !project.vip).map((project) => ({
                value: project.id,
                icon: Building2,
                title: project.name[locale],
                description: project.developer[locale],
              }))}
            />
            <GlassButton
              onClick={() => {
                setBooked((current) => ({ ...current, [choosingDay]: projectId }));
                setChoosingDay(undefined);
              }}
            >
              {tr('Book This Day', 'احجز هذا اليوم')}
            </GlassButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
