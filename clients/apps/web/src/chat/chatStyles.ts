import {
  ChatSenderType,
  ConversationState,
  WebhookDeliveryStatus,
  type ChatSenderTypeValue,
  type ConversationStateValue,
  type WebhookDeliveryStatusValue,
} from '@yallabroker/core';
import type { ChatCopy } from '@yallabroker/core/copy';

export type PillTone = 'neutral' | 'success' | 'gold' | 'danger';

export const CONVERSATION_STATE_TONE: Record<ConversationStateValue, PillTone> = {
  [ConversationState.AiActive]: 'neutral',
  [ConversationState.WaitingForHuman]: 'gold',
  [ConversationState.HumanActive]: 'success',
  [ConversationState.Closed]: 'neutral',
  [ConversationState.Archived]: 'neutral',
};

export const WEBHOOK_DELIVERY_TONE: Record<WebhookDeliveryStatusValue, PillTone> = {
  [WebhookDeliveryStatus.Pending]: 'neutral',
  [WebhookDeliveryStatus.Succeeded]: 'success',
  [WebhookDeliveryStatus.Retrying]: 'gold',
  [WebhookDeliveryStatus.FailedPermanent]: 'danger',
  [WebhookDeliveryStatus.DeadLetter]: 'danger',
};

export const SENDER_BUBBLE_STYLE: Record<ChatSenderTypeValue, string> = {
  [ChatSenderType.Broker]: 'bg-emerald-deep text-white',
  [ChatSenderType.AiAssistant]: 'border border-hairline bg-surface text-ink',
  [ChatSenderType.DeveloperHuman]: 'border border-emerald-deep/30 bg-emerald-deep/10 text-ink',
  [ChatSenderType.System]: 'border border-hairline bg-ink/5 text-ink-soft',
};

export function conversationStateLabel(state: ConversationStateValue, t: ChatCopy): string {
  switch (state) {
    case ConversationState.AiActive:
      return t.states.aiActive;
    case ConversationState.WaitingForHuman:
      return t.states.waitingForHuman;
    case ConversationState.HumanActive:
      return t.states.humanActive;
    case ConversationState.Closed:
      return t.states.closed;
    case ConversationState.Archived:
      return t.states.archived;
    default:
      return t.states.aiActive;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
