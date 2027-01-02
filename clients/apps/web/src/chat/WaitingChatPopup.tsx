import { useQuery } from '@tanstack/react-query';
import { ConversationState } from '@yallabroker/core';
import { catalogCopy, chatCopy, waitingReasonText } from '@yallabroker/core/copy';
import { GlassButton, Modal, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { chatConversationsQuery, useChatRealtime } from './queries';

/** Calls an employee, on any page, when the assistant hands a chat over. */
export function WaitingChatPopup() {
  const { locale } = useLocale();
  const t = chatCopy(locale).waiting;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState<string[]>([]);
  // The popup is on every page, so its connection also keeps the other chat lists current.
  useChatRealtime(null, import.meta.env.VITE_SAMPLE_DATA !== 'true', 10_000);
  const waiting = useQuery(chatConversationsQuery({ state: ConversationState.WaitingForHuman })).data?.items ?? [];
  const next = waiting.find((chat) => !closed.includes(chat.id) && pathname !== `/portal/chat/${chat.id}`);
  if (!next) return null;
  const close = () => setClosed((ids) => [...ids, next.id]);
  return (
    <Modal open onClose={close} closeLabel={catalogCopy[locale].close} title={t.title} description={t.text(next.brokerDisplayName, next.brokerageName)}>
      {next.escalationReason && <p dir="auto" className="mb-5 wrap-anywhere text-sm">{waitingReasonText(next.escalationReason, locale)}</p>}
      <div className="s-chips">
        <GlassButton
          type="button"
          onClick={() => {
            close();
            void navigate(`/portal/chat/${next.id}?join=1`);
          }}
        >
          {t.open}
        </GlassButton>
        <GlassButton type="button" variant="glass" onClick={close}>{t.later}</GlassButton>
      </div>
    </Modal>
  );
}
