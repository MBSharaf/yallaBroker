import { cn, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Chat } from './Chat';
import { THREADS, UNITS, type Message } from './sample';
import { useMoney, useTr } from './useTr';

export function InboxScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const money = useMoney();
  const [threadId, setThreadId] = useState('nile');
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  const [takenOver, setTakenOver] = useState<ReadonlySet<string>>(new Set());
  const [replies, setReplies] = useState<Record<string, Message[]>>({});

  const threads = THREADS.filter((item) => !onlyWaiting || item.needsHuman);
  const thread = THREADS.find((item) => item.id === threadId);
  const unit = UNITS[0];
  if (!thread || !unit) return null;

  const human = takenOver.has(thread.id);
  const toggleTakeover = () =>
    setTakenOver((current) => {
      const next = new Set(current);
      if (!next.delete(thread.id)) next.add(thread.id);
      return next;
    });

  return (
    <div className="grid items-stretch gap-6 lg:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[280px_minmax(0,1fr)_300px]">
      <GlassCard className="p-4">
        <h2 className="px-2 text-lg font-bold">{tr('Brokerage Chats', 'محادثات الشركات')}</h2>
        <div className="my-4 flex gap-2">
          {[false, true].map((waiting) => (
            <GlassButton
              key={String(waiting)}
              size="sm"
              variant={onlyWaiting === waiting ? 'primary' : 'glass'}
              aria-pressed={onlyWaiting === waiting}
              onClick={() => setOnlyWaiting(waiting)}
            >
              {waiting ? tr('Needs a person', 'تحتاج موظفًا') : tr('All', 'الكل')}
            </GlassButton>
          ))}
        </div>
        <ul className="flex flex-col gap-2">
          {threads.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={item.id === thread.id}
                onClick={() => setThreadId(item.id)}
                className={cn(
                  'flex w-full cursor-pointer flex-col items-start gap-2 rounded-btn border p-3.5 text-start text-sm transition-colors',
                  item.id === thread.id ? 'border-emerald-deep/40 bg-mint-tint/50' : 'border-transparent hover:bg-mint-tint/30',
                )}
              >
                <span className="font-semibold">{item.company[locale]}</span>
                <span className="w-full truncate text-ink-soft">{item.messages.at(-1)?.text[locale]}</span>
                {item.needsHuman && !takenOver.has(item.id) && <StatusPill tone="gold">{tr('Needs a person', 'تحتاج موظفًا')}</StatusPill>}
              </button>
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard className="flex min-h-[560px] flex-col overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-ink/10 p-5">
          <div className="me-auto">
            <h2 className="font-bold">{thread.company[locale]}</h2>
            <p className="text-sm text-ink-soft">{thread.broker[locale]}</p>
          </div>
          <StatusPill tone={human ? 'gold' : 'success'} dot>
            {human ? tr('You are replying', 'أنت ترد الآن') : tr('AI is replying', 'المساعد يرد الآن')}
          </StatusPill>
          <GlassButton size="sm" variant={human ? 'glass' : 'primary'} onClick={toggleTakeover}>
            {human ? tr('Hand Back to AI', 'إعادة للمساعد') : tr('Take Over Chat', 'استلام المحادثة')}
          </GlassButton>
        </div>
        <Chat
          viewer="developer"
          messages={[...thread.messages, ...(replies[thread.id] ?? [])]}
          disabled={!human}
          placeholder={human ? tr('Reply as the sales team…', 'رد باسم فريق المبيعات…') : tr('Take over to reply', 'استلم المحادثة للرد')}
          onSend={(text) =>
            setReplies((current) => {
              const existing = current[thread.id] ?? [];
              return {
                ...current,
                [thread.id]: [
                  ...existing,
                  { id: `${thread.id}-reply-${Date.now()}-${existing.length}`, from: 'employee', text: { en: text, ar: text } },
                ],
              };
            })
          }
        />
      </GlassCard>

      <GlassCard className="flex flex-col gap-5 lg:col-span-2 2xl:col-span-1">
        <h2 className="text-lg font-bold">{tr('Broker and Unit', 'الوسيط والوحدة')}</h2>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{thread.company[locale]}</p>
            {thread.vip && <StatusPill tone="gold">VIP</StatusPill>}
          </div>
          <p className="mt-1 text-sm text-ink-soft">{tr('14 closed deals · 29 CILs', '14 صفقة مغلقة · 29 CIL')}</p>
        </div>
        <div className="rounded-panel border border-ink/10 bg-white p-4">
          <p className="text-sm text-ink-soft">{tr('Unit in this chat', 'الوحدة في المحادثة')}</p>
          <p className="mt-1 font-bold"><bdi dir="ltr">{unit.code}</bdi></p>
          <p className="mt-1 text-sm">{money(unit.price)}</p>
        </div>
      </GlassCard>
    </div>
  );
}
