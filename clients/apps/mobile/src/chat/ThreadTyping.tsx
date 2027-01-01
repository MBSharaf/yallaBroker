import { assistantWait, type ChatMessage } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import { useEffect, useState, type ComponentProps } from 'react';
import { useLocale } from '../session/locale';
import { Dots } from '../ui/motion';
import { colors } from '../ui/theme';
import { Bubble } from './Bubble';

const TINTS = [colors.green, colors.badge, '#AFBF28'] as const;

/** Shown while the broker's question is the newest message and the assistant has not answered it yet. Give it the message as `key`. */
export function ThreadTyping({ newest, name, side }: {
  newest: ChatMessage | undefined;
  name: string;
  /** Where the assistant's messages stand: it works for the developer, so a developer has them on their own side. */
  side: ComponentProps<typeof Bubble>['side'];
}) {
  const { locale } = useLocale();
  const [left, setLeft] = useState(() => assistantWait(newest));
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(0), left);
    return () => clearTimeout(timer);
  }, [left]);
  if (left <= 0) return null;
  return (
    <Bubble look="assistant" side={side} name={chatCopy(locale).typingText(name)}>
      <Dots tints={TINTS} />
    </Bubble>
  );
}
