import type { ConversationSummary } from '@yallabroker/core';
import { chatCopy, waitingReasonText } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import X from 'lucide-react-native/icons/x';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { secureStore } from '../session/secureStore';
import { IconButton } from '../ui/Button';
import { Rise } from '../ui/motion';
import { colors, radius, shadow } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { useWaitingChats } from './useWaitingChats';

const KEY = 'yb-chats-put-off';
/** The secure store of a phone may refuse more than 2048 bytes, and one chat takes about 70. */
const KEEP = 25;
/** Then it goes by itself, or it would cover the title of the screen. The bar and the home screen still count the chat. */
const SHOWN_MS = 8_000;

/** The chats that the reader put off: the id of each, with the time of its last request. */
type PutOff = Record<string, string>;

function readPutOff(stored: string | null): PutOff {
  try {
    const value: unknown = JSON.parse(stored ?? '{}');
    return typeof value === 'object' && value !== null ? (value as PutOff) : {};
  } catch {
    return {};
  }
}

/** What is put off, also after the app was closed. Null until the phone has read it, so nothing shows for a moment and goes. */
function usePutOff() {
  const [putOff, setPutOff] = useState<PutOff | null>(null);
  useEffect(() => {
    let open = true;
    void secureStore.get(KEY).catch(() => null).then((stored) => open && setPutOff(readPutOff(stored)));
    return () => {
      open = false;
    };
  }, []);
  const add = (chats: ConversationSummary[]) => {
    const added = chats.map(({ id, lastMessageAtUtc }) => [id, lastMessageAtUtc] as const);
    const ids = new Set(chats.map(({ id }) => id));
    const next = [...added, ...Object.entries(putOff ?? {}).filter(([id]) => !ids.has(id))];
    setPutOff(Object.fromEntries(next));
    void secureStore.set(KEY, JSON.stringify(Object.fromEntries(next.slice(0, KEEP)))).catch(() => undefined);
  };
  return { putOff, add };
}

/** Calls an employee, on any main screen, when the assistant hands a chat over. A small banner: the screen stays in use. */
export function WaitingChatPopup() {
  const { locale } = useLocale();
  const t = chatCopy(locale).waiting;
  const { top } = useSafeAreaInsets();
  const { can } = usePermissions();
  const { chats } = useWaitingChats();
  const { putOff, add } = usePutOff();
  const [seen, setSeen] = useState<PutOff>({});
  // Every new request writes a message, so its time tells it from the one that was put off.
  const calling = putOff ? chats.filter(({ id, lastMessageAtUtc }) => putOff[id] !== lastMessageAtUtc && seen[id] !== lastMessageAtUtc) : [];
  const [next, ...others] = calling;
  const shown = calling.map(({ id, lastMessageAtUtc }) => `${id} ${lastMessageAtUtc}`).join();
  useEffect(() => {
    if (shown === '') return;
    const timer = setTimeout(() => setSeen((now) => ({ ...now, ...Object.fromEntries(shown.split(',').map((one) => one.split(' '))) })), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  if (!next || !can('chat.takeover')) return null;
  const who = t.text(next.brokerDisplayName, next.brokerageName);
  return (
    <View pointerEvents="box-none" style={[styles.place, { top: top + 8 }]}>
      <Rise key={next.id} style={styles.banner}>
        <Pressable
          accessibilityRole="button"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${t.open}: ${who}`}
          onPress={() => {
            add([next]);
            router.push(`/chat/${next.id}?join=1`);
          }}
          style={styles.words}
        >
          <Txt bold color={colors.white}>{t.title}</Txt>
          <Txt look="small" color={colors.white}>{others.length > 0 ? `${who} ${t.more(others.length)}` : who}</Txt>
          {next.escalationReason && <Txt look="small" color={SOFT} numberOfLines={2}>{waitingReasonText(next.escalationReason, locale)}</Txt>}
          <Txt look="small" bold color={colors.emeraldAccent}>{t.open}</Txt>
        </Pressable>
        <IconButton icon={X} label={t.later} onPress={() => add(calling)} />
      </Rise>
    </View>
  );
}

const SOFT = 'rgba(255, 255, 255, 0.78)';
const styles = StyleSheet.create({
  place: { position: 'absolute', left: 12, right: 12, zIndex: 10, alignItems: 'center' },
  banner: { width: '100%', maxWidth: 560, flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: radius.card, backgroundColor: colors.slate900, boxShadow: shadow },
  words: { flex: 1, gap: 1 },
});
