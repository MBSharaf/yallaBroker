import { DataTable, GlassButton, GlassCard, SelectField, StatusPill, useLocale, usePulse, useToast } from '@yallabroker/ui';
import { Lock } from 'lucide-react';
import { useRef, useState } from 'react';
import { Chat } from './Chat';
import { ProjectArt } from './ProjectArt';
import { UNITS, type Message } from './sample';
import { useMoney, useTr } from './useTr';

const OPENING: Message = {
  id: 'opening',
  from: 'ai',
  text: {
    en: 'Hello. I am the AI assistant of Palm Crest. Ask me about prices, plans or availability.',
    ar: 'أهلًا. أنا المساعد الذكي لشركة بالم كريست. اسألني عن الأسعار أو الخطط أو التوفر.',
  },
};
const REPLY_TEXT = {
  en: 'PC-A104 fits: 3 bedrooms, 165 m², EGP 8.95M with 10% down over 8 years.',
  ar: 'الوحدة PC-A104 مناسبة: 3 غرف، 165 م²، بسعر 8.95 مليون جنيه ومقدم 10% على 8 سنوات.',
};

export function ProjectScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const money = useMoney();
  const notify = useToast();
  const [bedrooms, setBedrooms] = useState('');
  const [locked, setLocked] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([OPENING]);
  const unitsRef = useRef<HTMLDivElement>(null);
  const pulse = usePulse(unitsRef);
  const units = UNITS.filter((unit) => !bedrooms || unit.bedrooms === Number(bedrooms));

  const lock = (code: string) => {
    setLocked((current) => [...current, code]);
    notify(tr(`CIL locked for ${code}`, `تم توثيق CIL للوحدة ${code}`));
    pulse();
  };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-6">
        <GlassCard>
          <ProjectArt className="h-52" />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-extrabold">{tr('Palm Crest East', 'بالم كريست إيست')}</h2>
            <StatusPill tone="success" dot>{tr('Synced 2 min ago', 'تمت المزامنة منذ دقيقتين')}</StatusPill>
            <StatusPill tone="gold">{tr('Commission 3.5%', 'العمولة 3.5%')}</StatusPill>
          </div>
          <ul className="mt-4 flex flex-wrap gap-2">
            {[
              `${tr('From', 'من')} ${money(6_750_000)}`,
              tr('10% down', 'مقدم 10%'),
              tr('8-year plan', 'تقسيط 8 سنوات'),
              tr('Delivery 2028', 'التسليم 2028'),
            ].map((fact) => (
              <li key={fact} className="rounded-input border border-ink/10 bg-white px-3 py-2 text-sm font-medium">{fact}</li>
            ))}
          </ul>
        </GlassCard>
        <div ref={unitsRef} className="yb-glass-card min-w-0 p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-bold">{tr('Available Units', 'الوحدات المتاحة')}</h2>
            <SelectField
              label={tr('Bedrooms', 'عدد الغرف')}
              hideLabel
              value={bedrooms}
              onChange={(event) => setBedrooms(event.target.value)}
              options={[
                { value: '', label: tr('Any size', 'كل الأحجام') },
                ...[2, 3, 4, 5].map((count) => ({ value: String(count), label: tr(`${count} bedrooms`, `${count} غرف`) })),
              ]}
            />
          </div>
          <DataTable
            label={tr('Available Units', 'الوحدات المتاحة')}
            rows={units}
            rowKey={(row) => row.code}
            columns={[
              { key: 'code', header: tr('Unit', 'الوحدة'), cell: (row) => <bdi dir="ltr" className="font-semibold">{row.code}</bdi> },
              { key: 'specs', header: tr('Specs', 'المواصفات'), cell: (row) => `${row.type[locale]} · ${row.area} ${tr('m²', 'م²')}` },
              { key: 'price', header: tr('Price', 'السعر'), cell: (row) => money(row.price) },
              {
                key: 'action',
                header: tr('Action', 'الإجراء'),
                cell: (row) =>
                  locked.includes(row.code) ? (
                    <StatusPill tone="success">{tr('CIL locked', 'تم التوثيق')}</StatusPill>
                  ) : (
                    <GlassButton size="sm" aria-label={`${tr('Lock CIL', 'توثيق CIL')}: ${row.code}`} onClick={() => lock(row.code)}>
                      <Lock aria-hidden className="size-4" />
                      {tr('Lock CIL', 'توثيق CIL')}
                    </GlassButton>
                  ),
              },
            ]}
          />
        </div>
      </div>
      <GlassCard className="flex h-[640px] flex-col overflow-hidden p-0 xl:sticky xl:top-6">
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 p-5">
          <h2 className="font-bold">{tr('Palm Crest AI Agent', 'المساعد الذكي لبالم كريست')}</h2>
          <StatusPill tone="success" dot>{tr('Live 24/7', 'متاح 24/7')}</StatusPill>
        </div>
        <Chat
          viewer="broker"
          messages={messages}
          placeholder={tr('Ask about a unit…', 'اسأل عن وحدة…')}
          onSend={(text) =>
            setMessages((current) => {
              const stamp = `${Date.now()}-${current.length}`;
              return [
                ...current,
                { id: `broker-${stamp}`, from: 'broker', text: { en: text, ar: text } },
                { id: `ai-${stamp}`, from: 'ai', text: REPLY_TEXT },
              ];
            })
          }
        />
      </GlassCard>
    </div>
  );
}
