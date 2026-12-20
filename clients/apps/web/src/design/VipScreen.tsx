import { GlassButton, GlassCard, GlassSwitch, Notice, RoleCards, StatusPill, useToast } from '@yallabroker/ui';
import { CalendarDays, Rocket, Zap } from 'lucide-react';
import { useState } from 'react';
import { THREADS } from './sample';
import { useMoney, useTr } from './useTr';

const MESSAGE = {
  en: 'Palm Crest East: the new price list is live. Ask our AI agent about availability or register your client here: yallabroker.com/p/palm-east',
  ar: 'بالم كريست إيست: قائمة الأسعار الجديدة متاحة الآن. اسأل المساعد الذكي عن التوفر أو سجّل عميلك من هنا: yallabroker.com/p/palm-east',
};

type Boost = 'push' | 'weekly' | 'launch';

export function VipScreen() {
  const tr = useTr();
  const money = useMoney();
  const notify = useToast();
  const [partners, setPartners] = useState(THREADS.map((thread) => thread.id));
  const [early, setEarly] = useState(true);
  const [boost, setBoost] = useState<Boost>('weekly');
  const [requested, setRequested] = useState(false);

  const copyMessage = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => notify(tr('Message copied. Paste it in WhatsApp.', 'تم نسخ الرسالة. الصقها في واتساب.')),
      () => notify(tr('Copying is blocked in this browser.', 'النسخ غير مسموح في هذا المتصفح.'), 'danger'),
    );
  const message = tr(MESSAGE.en, MESSAGE.ar);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <GlassCard className="flex flex-col gap-5">
        <h2 className="text-lg font-bold">{tr('Dual VIP Access', 'وصول VIP المزدوج')}</h2>
        <div className="flex items-center justify-between gap-4 rounded-panel border border-vip-gold/40 bg-vip-gold-bg p-4 text-vip-gold-ink">
          <div>
            <p id="platform-vip" className="text-sm font-bold">{tr('Platform VIP, 48h early', 'VIP المنصة، قبل السوق بـ48 ساعة')}</p>
            <p className="mt-1 text-sm">{tr('New launches open to VIP brokerages first.', 'تظهر الإطلاقات الجديدة لشركات VIP أولًا.')}</p>
          </div>
          <GlassSwitch aria-labelledby="platform-vip" checked={early} onCheckedChange={setEarly} />
        </div>
        <div>
          <h3 className="text-sm font-bold">{tr(`My VIP Partners (${partners.length})`, `شركاء VIP الخاصون بي (${partners.length})`)}</h3>
          <ul className="mt-2 flex flex-col divide-y divide-ink/10">
            {THREADS.map((thread) => {
              const partner = partners.includes(thread.id);
              const name = tr(thread.company.en, thread.company.ar);
              return (
                <li key={thread.id} className="flex flex-wrap items-center gap-3 py-3.5">
                  <span className="text-sm font-semibold">{name}</span>
                  {thread.vip && <StatusPill tone="gold">VIP</StatusPill>}
                  <GlassButton
                    size="sm"
                    variant={partner ? 'ghost' : 'glass'}
                    className="ms-auto"
                    aria-label={`${partner ? tr('Remove', 'إزالة') : tr('Add', 'إضافة')}: ${name}`}
                    onClick={() =>
                      setPartners((current) =>
                        partner ? current.filter((id) => id !== thread.id) : [...current, thread.id],
                      )
                    }
                  >
                    {partner ? tr('Remove', 'إزالة') : tr('Add', 'إضافة')}
                  </GlassButton>
                </li>
              );
            })}
          </ul>
        </div>
      </GlassCard>

      <GlassCard className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-bold">{tr('WhatsApp Update', 'تحديث واتساب')}</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {tr('Public details only. VIP units are never included.', 'بيانات عامة فقط. وحدات VIP لا تُضاف أبدًا.')}
          </p>
        </div>
        <p className="rounded-panel rounded-ss-none border border-emerald-deep/15 bg-mint-tint/60 p-4 text-sm leading-relaxed">{message}</p>
        <GlassButton onClick={() => void copyMessage(message)}>{tr('Copy for WhatsApp', 'نسخ لواتساب')}</GlassButton>
      </GlassCard>

      <GlassCard className="flex flex-col gap-5 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Launch Boost</h2>
          <StatusPill tone="gold">{tr('One ad a day on the platform', 'إعلان واحد يوميًا على المنصة')}</StatusPill>
        </div>
        <RoleCards
          label="Launch Boost"
          value={boost}
          onValueChange={(next) => {
            setBoost(next);
            setRequested(false);
          }}
          options={[
            { value: 'push', icon: Zap, title: `${tr('Quick Push', 'إشعار سريع')} · ${money(7500)}`, description: tr('One notification to every broker', 'إشعار واحد لكل الوسطاء') },
            { value: 'weekly', icon: CalendarDays, title: `${tr('Weekly Featured', 'تثبيت أسبوعي')} · ${money(20000)}`, description: tr('Top of the marketplace for 7 days', 'أعلى السوق لمدة 7 أيام') },
            { value: 'launch', icon: Rocket, title: `${tr('2-Week Launch', 'حملة أسبوعين')} · ${money(40000)}`, description: tr('14 days, 2 notifications and a pinned post', '14 يومًا وإشعاران ومنشور مثبت') },
          ]}
        />
        {requested ? (
          <Notice tone="success">{tr('Request sent. We will confirm the date.', 'تم إرسال الطلب. سنؤكد لك الموعد.')}</Notice>
        ) : (
          <GlassButton className="self-start" onClick={() => setRequested(true)}>
            {tr('Request This Boost', 'اطلب هذه الحملة')}
          </GlassButton>
        )}
      </GlassCard>
    </div>
  );
}
