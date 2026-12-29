import { ChatMessageType, ChatSenderType, errorMessage, formatDate, formatMoney, resolveUrl, type ChatMessage, type OutgoingMessage } from '@yallabroker/core';
import { catalogCopy, chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import Paperclip from 'lucide-react-native/icons/paperclip';
import Play from 'lucide-react-native/icons/play';
import { Linking, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Button } from '../ui/Button';
import { Photo } from '../ui/Photo';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { Bubble } from './Bubble';

interface MessageListProps {
  messages: ChatMessage[];
  mine: 'developer' | 'broker';
  /** Written, and not in the server's list yet. */
  waiting?: { message: OutgoingMessage; error: Error | null; retry: () => void }[];
}

/** The messages of a chat. The reader's own ones are on their side. */
export function MessageList({ messages, mine, waiting = [] }: MessageListProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const roles: Record<number, string> = { [ChatSenderType.AiAssistant]: t.identity.aiBadge, [ChatSenderType.DeveloperHuman]: t.identity.humanBadge, [ChatSenderType.Broker]: t.identity.brokerBadge };
  return (
    <View style={{ gap: 10 }}>
      {messages.map((message) => {
        if (message.senderType === ChatSenderType.System) {
          return <Txt key={message.id} look="small" color={colors.slate600} style={{ textAlign: 'center', paddingHorizontal: 20 }}>{systemNoticeText(message.textContent ?? '', locale)}</Txt>;
        }
        const isMine = message.senderType === (mine === 'broker' ? ChatSenderType.Broker : ChatSenderType.DeveloperHuman);
        const look = isMine ? 'mine' : message.senderType === ChatSenderType.AiAssistant ? 'assistant' : 'person';
        return (
          <Bubble key={message.clientMessageId ?? message.id} look={look} name={`${message.senderDisplayName} · ${roles[message.senderType] ?? ''}`} time={formatDate(message.createdAtUtc, locale)} text={message.textContent}>
            {message.attachments.map((file) => (
              <View key={file.id} style={{ gap: 6, minWidth: 200 }}>
                {file.attachmentKind === ChatMessageType.Image && <Photo url={file.downloadUrl} label={file.fileName} />}
                <Button small variant="glass" icon={file.attachmentKind === ChatMessageType.VoiceNote || file.attachmentKind === ChatMessageType.Audio ? Play : Paperclip} label={file.fileName} onPress={() => void Linking.openURL(resolveUrl(file.downloadUrl))} />
              </View>
            ))}
            {message.referencedUnits.map((unit) => (
              <View key={unit.unitId} style={{ borderRadius: 14, padding: 10, backgroundColor: 'rgba(255, 255, 255, 0.85)' }}>
                <Txt look="small" bold>{[unit.projectName, unit.unitCode].filter(Boolean).join(' · ')}</Txt>
                <Txt look="small">{formatMoney(unit.price, locale)} · {unit.areaSqm} {catalogCopy[locale].sqm}</Txt>
              </View>
            ))}
          </Bubble>
        );
      })}
      {waiting.map(({ message, error, retry }) => (
        <Bubble key={message.clientMessageId} look="mine" name={`${message.senderDisplayName} · ${roles[message.senderType] ?? ''}`} time={error ? undefined : t.sending} text={message.text}>
          {message.files.map((file) => <Txt key={file.id} look="small">{file.fileName}</Txt>)}
          {error && (
            <View accessibilityRole="alert" style={{ gap: 6 }}>
              <Txt look="small" bold color={colors.danger}>{t.notSent}: {errorMessage(error, locale)}</Txt>
              <Button small variant="glass" label={t.actions.retry} onPress={retry} />
            </View>
          )}
        </Bubble>
      ))}
    </View>
  );
}
