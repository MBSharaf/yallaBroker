import { ChatMessageType, ChatSenderType, errorMessage, formatDate, type ChatAttachment, type ChatMessage, type Locale, type OutgoingMessage } from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { Bubble } from './Bubble';
import { ChatPhoto } from './ChatPhoto';
import { FileRow } from './FileRow';
import { RetryButton } from './RetryButton';
import { UnitMention } from './UnitMention';
import { VoiceNote } from './VoiceNote';

/** Who reads the chat. */
export type Reader = 'developer' | 'broker';

const isSound = ({ attachmentKind }: ChatAttachment) => attachmentKind === ChatMessageType.VoiceNote || attachmentKind === ChatMessageType.Audio;

function nameOf({ senderType, senderDisplayName }: Pick<ChatMessage, 'senderType' | 'senderDisplayName'>, locale: Locale) {
  const { identity } = chatCopy(locale);
  const roles: Record<number, string> = { [ChatSenderType.AiAssistant]: identity.aiBadge, [ChatSenderType.DeveloperHuman]: identity.humanBadge, [ChatSenderType.Broker]: identity.brokerBadge };
  return [senderDisplayName, roles[senderType]].filter(Boolean).join(' · ');
}

/** One message with everything in it. The assistant works for the developer, so a developer sees it on their own side. */
export function MessageItem({ message, mine }: { message: ChatMessage; mine: Reader }) {
  const { locale } = useLocale();
  const { senderType } = message;
  if (senderType === ChatSenderType.System) {
    return <Txt look="small" color={colors.slate600} style={{ textAlign: 'center', paddingHorizontal: 20 }}>{systemNoticeText(message.textContent ?? '', locale)}</Txt>;
  }
  const isMine = senderType === (mine === 'broker' ? ChatSenderType.Broker : ChatSenderType.DeveloperHuman);
  const isFromBroker = senderType === ChatSenderType.Broker;
  return (
    <Bubble
      look={isMine ? 'mine' : senderType === ChatSenderType.AiAssistant ? 'assistant' : 'person'}
      side={isFromBroker === (mine === 'broker') ? 'reader' : 'other'}
      name={nameOf(message, locale)}
      time={formatDate(message.createdAtUtc, locale)}
      text={message.textContent}
    >
      {message.attachments.map((file) => {
        if (isSound(file)) return <VoiceNote key={file.id} file={file} />;
        return file.attachmentKind === ChatMessageType.Image ? <ChatPhoto key={file.id} file={file} /> : <FileRow key={file.id} file={file} />;
      })}
      {message.referencedUnits.map((unit) => <UnitMention key={unit.unitId} unit={unit} reader={mine} small={message.referencedUnits.length > 1} />)}
    </Bubble>
  );
}

interface WaitingItemProps {
  message: OutgoingMessage;
  error: Error | null;
  retry: () => void;
}

/** A message of the reader that is written, and not in the server's list yet. */
export function WaitingItem({ message, error, retry }: WaitingItemProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const tr = useTr();
  return (
    <Bubble look="mine" name={nameOf(message, locale)} time={error ? undefined : t.sending} text={message.text}>
      {message.files.map((file) => <Txt key={file.id} look="small">{isSound(file) ? tr('Voice message', 'رسالة صوتية') : file.fileName}</Txt>)}
      {error && (
        <View accessibilityRole="alert" style={{ gap: 6 }}>
          <Txt look="small" bold color={colors.danger}>{t.notSent}: {errorMessage(error, locale)}</Txt>
          <RetryButton onPress={retry} />
        </View>
      )}
    </Bubble>
  );
}
