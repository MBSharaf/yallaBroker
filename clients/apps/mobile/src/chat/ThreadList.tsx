import type { ChatMessage } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { colors, radius, shadow } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { MessageItem, WaitingItem } from './MessageItem';
import type { useOutbox } from './useOutbox';

type Waiting = ReturnType<typeof useOutbox>['waiting'][number];
type ThreadRow = { key: string; message: ChatMessage } | { key: string; waiting: Waiting };

interface ThreadListProps {
  /** The newest first. */
  messages: ChatMessage[];
  waiting: Waiting[];
  mine: 'developer' | 'broker';
  /** Under the newest message, such as the dots of the assistant. */
  end?: ReactElement;
  loadingOlder: boolean;
  onOlder: () => void;
}

/** Closer to the end than this, the reader follows the chat. Further up, new messages do not move the list. */
const END_ZONE = 80;
const FOLLOW = { minIndexForVisible: 0, autoscrollToTopThreshold: END_ZONE };

/** A message keeps its key when the server has it, so it does not blink. */
const rowsOf = (messages: ChatMessage[], waiting: Waiting[]): ThreadRow[] => [
  ...waiting.map((one) => ({ key: one.message.clientMessageId, waiting: one })).reverse(),
  ...messages.map((message) => ({ key: message.clientMessageId ?? message.id, message })),
];

/** The messages, upside down: the list begins at the newest one, so it opens there without a jump. */
export function ThreadList({ messages, waiting, mine, end, loadingOlder, onOlder }: ThreadListProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const tr = useTr();
  const list = useRef<FlatList<ThreadRow>>(null);
  const rows = rowsOf(messages, waiting);
  const newest = rows[0]?.key ?? '';
  // The newest message when the reader went up. Null at the end of the chat.
  const [leftAt, setLeftAt] = useState<string | null>(null);
  const toEnd = () => list.current?.scrollToOffset({ offset: 0, animated: true });

  // The reader's own message always shows.
  const sent = waiting.at(-1)?.message.clientMessageId;
  useEffect(() => {
    if (sent) list.current?.scrollToOffset({ offset: 0, animated: true });
  }, [sent]);

  if (rows.length === 0) {
    return <View style={styles.empty}><Txt color={colors.slate600} style={{ textAlign: 'center' }}>{t.emptyThread}</Txt></View>;
  }
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ref={list}
        testID="thread"
        inverted
        data={rows}
        renderItem={({ item }) => (
          <View style={styles.row}>
            {'message' in item ? <MessageItem message={item.message} mine={mine} /> : <WaitingItem {...item.waiting} />}
          </View>
        )}
        ListHeaderComponent={end ? <View style={styles.row}>{end}</View> : undefined}
        ListFooterComponent={loadingOlder ? <ActivityIndicator accessibilityLabel={tr('Loading', 'جارٍ التحميل')} color={colors.emeraldDeep} style={{ padding: 12 }} /> : undefined}
        maintainVisibleContentPosition={FOLLOW}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => {
          const away = nativeEvent.contentOffset.y > END_ZONE;
          setLeftAt((now) => (away ? (now ?? newest) : null));
        }}
        onEndReached={onOlder}
        onEndReachedThreshold={0.6}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      />
      {leftAt !== null && leftAt !== newest && (
        <View pointerEvents="box-none" style={styles.jump}>
          <Pressable accessibilityRole="button" accessibilityLiveRegion="polite" onPress={toEnd} style={styles.jumpButton}>
            <ArrowDown size={16} color={colors.white} />
            <Txt look="small" bold color={colors.white} style={{ flexShrink: 1 }}>{t.newMessages}</Txt>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  row: { paddingVertical: 5 },
  jump: { position: 'absolute', bottom: 10, left: 12, right: 12, alignItems: 'center' },
  jumpButton: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, borderRadius: radius.button, paddingHorizontal: 16, backgroundColor: colors.slate900, boxShadow: shadow },
});
