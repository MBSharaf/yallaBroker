import { ConversationState, type ConversationSummary } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import FolderKanban from 'lucide-react-native/icons/folder-kanban';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale, useTr } from '../session/locale';
import { Button, IconButton } from '../ui/Button';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

interface ChatHeaderProps {
  /** Not there while it loads. */
  chat: ConversationSummary | undefined;
  isDeveloper: boolean;
  /** What the reader can do about who answers, such as handing the chat back. */
  action?: { label: string; busy: boolean; onPress: () => void } | false;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** The fixed top of a chat: who it is with, who answers now, and what can be done about that. */
export function ChatHeader({ chat, isDeveloper, action }: ChatHeaderProps) {
  const { top } = useSafeAreaInsets();
  const { locale, rtl } = useLocale();
  const t = chatCopy(locale);
  const tr = useTr();
  const about = chat && [isDeveloper && chat.brokerDisplayName, chat.contextProjectName, chat.contextUnitCode].filter(Boolean).join(' · ');
  return (
    <View testID="chat-header" style={[styles.header, { paddingTop: top + 8 }]}>
      <View style={styles.line}>
        <IconButton icon={ArrowLeft} flip={rtl} label={tr('Back', 'رجوع')} onPress={goBack} />
        <View style={{ flex: 1 }}>
          <Txt bold accessibilityRole="header" numberOfLines={1}>{chat ? (isDeveloper ? chat.brokerageName : chat.developerName) : t.title}</Txt>
          {about ? <Txt look="small" color={colors.slate600} numberOfLines={1}>{about}</Txt> : null}
        </View>
        {chat?.contextProjectId && (
          <IconButton icon={FolderKanban} label={t.actions.openProject} onPress={() => router.push(`${isDeveloper ? '/project' : '/marketplace/project'}/${chat.contextProjectId}` as never)} />
        )}
      </View>
      {chat && (
        <View style={styles.line}>
          <WhoAnswers chat={chat} />
          {action && <View style={{ maxWidth: '55%' }}><Button small variant="glass" label={action.label} busy={action.busy} onPress={action.onPress} /></View>}
        </View>
      )}
    </View>
  );
}

/** Who answers now: the assistant, nobody yet, or an employee by name. */
function WhoAnswers({ chat }: { chat: ConversationSummary }) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const looks: Record<ConversationSummary['state'], { dot: string; text: string }> = {
    [ConversationState.AiActive]: { dot: colors.green, text: t.answers.assistant },
    [ConversationState.WaitingForHuman]: { dot: colors.danger, text: t.answers.waiting },
    [ConversationState.HumanActive]: { dot: colors.badge, text: t.answers.employee(chat.activeHumanDisplayName ?? t.identity.humanBadge) },
    [ConversationState.Closed]: { dot: colors.slate500, text: t.states.closed },
    [ConversationState.Archived]: { dot: colors.slate500, text: t.states.archived },
  };
  const { dot, text } = looks[chat.state];
  return (
    <View accessible accessibilityLiveRegion="polite" style={styles.state}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Txt look="small" bold style={{ flex: 1 }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6, paddingHorizontal: 12, paddingBottom: 8, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.line },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' },
  state: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingStart: 4 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
