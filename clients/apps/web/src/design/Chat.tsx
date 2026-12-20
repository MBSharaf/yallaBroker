import { GlassButton, useLocale } from '@yallabroker/ui';
import { clsx } from 'clsx';
import { SendHorizontal, Sparkles } from 'lucide-react';
import { onFields } from '../account/onFields';
import type { Message } from './sample';
import { useTr } from './useTr';

interface ChatProps {
  messages: Message[];
  /** Whose messages sit on the end side. */
  viewer: 'broker' | 'developer';
  placeholder: string;
  disabled?: boolean;
  onSend: (text: string) => void;
}

export function Chat({ messages, viewer, placeholder, disabled = false, onSend }: ChatProps) {
  const { locale } = useLocale();
  const tr = useTr();
  const sender = {
    broker: tr('Broker', 'الوسيط'),
    ai: tr('AI assistant', 'المساعد الذكي'),
    employee: tr('Sales team', 'فريق المبيعات'),
  };
  return (
    <>
      <ol aria-live="polite" className="flex min-h-64 flex-1 flex-col gap-4 overflow-y-auto p-5">
        {messages.map((message, index) => {
          const mine = (message.from === 'broker') === (viewer === 'broker');
          return (
            <li key={index} className={clsx('flex max-w-[85%] flex-col gap-1', mine ? 'items-end self-end' : 'items-start')}>
              <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                {message.from === 'ai' && <Sparkles aria-hidden className="size-3.5 text-emerald-deep" />}
                {sender[message.from]}
              </span>
              <span
                className={clsx(
                  'rounded-panel px-4 py-3 text-sm leading-relaxed',
                  message.from === 'broker' && 'border border-ink/10 bg-white',
                  message.from === 'ai' && 'border border-emerald-deep/15 bg-mint-tint/70',
                  message.from === 'employee' && 'yb-glass-emerald rounded-panel',
                )}
              >
                {message.text[locale]}
              </span>
            </li>
          );
        })}
      </ol>
      <form
        className="flex gap-3 border-t border-ink/10 p-4"
        onSubmit={(event) => {
          const form = event.currentTarget;
          onFields<'text'>(({ text }) => {
            if (!text) return;
            onSend(text);
            form.reset();
          })(event);
        }}
      >
        <input
          name="text"
          aria-label={placeholder}
          placeholder={placeholder}
          autoComplete="off"
          disabled={disabled}
          className="h-11 min-w-0 flex-1 rounded-input border border-ink/15 bg-white px-4 text-sm placeholder:text-ink-muted disabled:bg-ink/5"
        />
        <GlassButton type="submit" size="icon" aria-label={tr('Send', 'إرسال')} disabled={disabled}>
          <SendHorizontal aria-hidden className="size-5 rtl:rotate-180" />
        </GlassButton>
      </form>
    </>
  );
}
