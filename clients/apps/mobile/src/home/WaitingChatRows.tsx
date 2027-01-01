import { CompanyType, type ConversationSummary } from '@yallabroker/core';
import { systemNoticeText, waitingReasonText } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useLocale, useTr } from '../session/locale';
import { useCurrentUser } from '../session/session';
import { Pill } from '../ui/Pill';
import { Row } from '../ui/Row';

const SHOWN = 3;

/** The chats that wait for an answer. A press opens the chat itself. */
export function WaitingChatRows({ chats }: { chats: ConversationSummary[] }) {
  const { locale } = useLocale();
  const tr = useTr();
  const isDeveloper = useCurrentUser().data?.companyType === CompanyType.Developer;
  return (
    <>
      {chats.slice(0, SHOWN).map((chat) => {
        const name = isDeveloper ? [chat.brokerDisplayName, chat.brokerageName].filter(Boolean).join(' · ') : chat.developerName;
        const why = isDeveloper && chat.escalationReason ? waitingReasonText(chat.escalationReason, locale) : chat.lastMessagePreview && systemNoticeText(chat.lastMessagePreview, locale);
        return <Row key={chat.id} avatar={name} title={name} lines={[why]} accessibilityLabel={`${tr('Open the chat', 'افتح المحادثة')}: ${name}`} end={<Pill tone="lime" label={tr('Chat', 'محادثة')} />} onPress={() => router.push(`/chat/${chat.id}`)} />;
      })}
      {chats.length > SHOWN && <Row title={tr('All the chats that wait', 'كل المحادثات المستنية')} lines={[]} end={<Pill tone="lime" label={String(chats.length)} />} onPress={() => router.push('/chat')} />}
    </>
  );
}
