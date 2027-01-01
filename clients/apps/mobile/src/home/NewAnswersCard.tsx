import { useWaitingChats } from '../chat/useWaitingChats';
import { useTr } from '../session/locale';
import { Card } from '../ui/Card';
import { Txt } from '../ui/Txt';
import { WaitingChatRows } from './WaitingChatRows';

/** Hidden while every chat is read. */
export function NewAnswersCard() {
  const tr = useTr();
  const { chats } = useWaitingChats();
  if (chats.length === 0) return null;
  return (
    <Card style={{ gap: 4 }}>
      <Txt look="heading">{tr('New answers in your chats', 'ردود جديدة في محادثاتك')}</Txt>
      <WaitingChatRows chats={chats} />
    </Card>
  );
}
