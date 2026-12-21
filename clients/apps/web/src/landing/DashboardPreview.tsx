import { BrandMark, useLocale, VerticalPillGauge } from '@yallabroker/ui';
import { Bot, Building2, Crown } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArchitecturalStageShowcase,
  type StageViewId,
} from '../spatial/ArchitecturalStageShowcase';
import { PINTEREST_ARCHITECTURE } from '../spatial/demoMedia';
import type { LandingCopy } from './copy';

/** Luminous real-photography architectural showcase on the landing hero. */
export function DashboardPreview({ copy }: { copy: LandingCopy['preview'] }) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const navigate = useNavigate();
  const [activeView, setActiveView] = useState<StageViewId>('floor1');
  const [activeSpot, setActiveSpot] = useState<string | null>(null);

  return (
    <div
      aria-label={copy.label}
      className="relative overflow-hidden rounded-[32px] border border-hairline bg-surface/92 p-4 shadow-[0_24px_60px_-22px_rgba(17,19,24,0.14)] backdrop-blur-xl sm:p-5"
    >
      {/* Top mini spatial studio bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl border border-hairline bg-canvas">
            <BrandMark className="size-6" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-ink">{copy.title}</p>
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
              <span aria-hidden className="size-1.5 rounded-full bg-[#65FAC3]" />
              {ar ? 'معاينة حية للمشروعات الفاخرة' : 'Live Luxury Real Estate Showcase'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              ['floor1', ar ? 'الفيلات' : 'Villas'],
              ['floor2', ar ? 'الساحل' : 'Coastal'],
              ['terrace', ar ? 'البنتهاوس' : 'Penthouse'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveView(id)}
              className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition-all ${
                activeView === id
                  ? 'spatial-pill-mint'
                  : 'border border-hairline bg-canvas text-ink-soft hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Luminous real architectural photography gallery */}
      <ArchitecturalStageShowcase
        heightClass="h-[340px] sm:h-[400px]"
        activeView={activeView}
        onChangeView={setActiveView}
        activeHotspotId={activeSpot}
        onSelectHotspot={setActiveSpot}
        prevLabel={ar ? 'الصورة السابقة' : 'Previous photo'}
        nextLabel={ar ? 'الصورة التالية' : 'Next photo'}
        slides={[
          {
            id: 'floor1',
            imageUrl: PINTEREST_ARCHITECTURE.villaHeroTwilight,
            alt: 'Palm Crest East Modern Luxury Villa with Warm Lighting and Infinity Pool',
            caption: ar
              ? 'Palm Crest East · التجمع الخامس — يبدأ من 7.9M ج.م'
              : 'Palm Crest East · New Cairo — From EGP 7.9M',
            badge: ar ? 'مخزون حي · متاح الآن' : 'Live Synced Inventory',
          },
          {
            id: 'floor2',
            imageUrl: PINTEREST_ARCHITECTURE.coastalInfinitySea,
            alt: 'Sidi Cove Ras El Hekma Sunlit Coastal Villa with Sea View Infinity Pool',
            caption: ar
              ? 'Sidi Cove Ras El Hekma · فيلات صف أول بحر'
              : 'Sidi Cove Ras El Hekma · Direct Sea Villas',
            badge: ar ? 'إطلاق مبكر VIP' : 'VIP Early Access',
          },
          {
            id: 'terrace',
            imageUrl: PINTEREST_ARCHITECTURE.interiorPenthouseCove,
            alt: 'Bright Luxury Penthouse Interior with Warm Ceiling Cove Lighting',
            caption: ar
              ? 'Penthouse PC-PH04 · تشطيب كامل بإطلالة بانورامية'
              : 'Penthouse PC-PH04 · Panoramic Park & Lagoon Views',
            badge: ar ? 'مساعد AI فوري' : 'AI Concierge Ready',
          },
        ]}
        hotspots={[
          {
            id: 'hero-ai',
            tone: 'lime',
            label: copy.agent,
            metric: copy.question,
            detail: copy.answer,
            actionLabel: ar ? 'ابدأ الآن' : 'Apply Now',
            onAction: () => void navigate('/apply'),
            icon: <Bot aria-hidden className="size-4" />,
          },
          {
            id: 'hero-vip',
            tone: 'lavender',
            label: copy.cils,
            metric: '186 CIL',
            detail: ar
              ? 'توثيق لحظي لملكية العميل بين المطور وشركة التسويق بختم زمني محمي.'
              : 'Timestamped client registration receipts between developers and brokerages.',
            actionLabel: ar ? 'تسجيل شركة' : 'Register Company',
            onAction: () => void navigate('/apply?role=brokerage'),
            icon: <Crown aria-hidden className="size-4" />,
          },
          {
            id: 'hero-units',
            tone: 'mint',
            label: copy.units,
            metric: '348',
            detail: ar
              ? 'تحديث فوري للأسعار والتوفر بالذكاء الاصطناعي من ملفات Excel في ثوانٍ.'
              : 'Live inventory & smart AI Excel price-sheet sync with atomic rollback protection.',
            actionLabel: ar ? 'انضم كمطور' : 'Join as Developer',
            onAction: () => void navigate('/apply?role=developer'),
            icon: <Building2 aria-hidden className="size-4" />,
          },
        ]}
      />

      {/* Bottom floating luminous frosted AI + vertical gauges strip */}
      <div className="mt-3 flex flex-wrap items-stretch gap-3">
        <div className="spatial-frosted-card flex min-w-0 flex-1 flex-col justify-between p-3.5 text-xs">
          <p className="flex items-center gap-2 font-extrabold text-ink">
            <span className="size-2 rounded-full bg-[#65FAC3]" />
            {copy.agent}
          </p>
          <p className="mt-2 rounded-xl bg-surface-muted px-3 py-1.5 text-ink-soft">{copy.question}</p>
          <p className="mt-1.5 rounded-xl bg-[#BEF9E3] px-3 py-1.5 font-semibold text-[#002C14]">
            {copy.answer}
          </p>
        </div>
        <div className="flex items-center gap-2 max-sm:hidden">
          <VerticalPillGauge value={68} tone="mint" label={copy.units} />
          <VerticalPillGauge value={45} tone="lavender" label={copy.cils} />
        </div>
      </div>
    </div>
  );
}
