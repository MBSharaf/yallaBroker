import {
  ConversationState,
  WebhookDeliveryStatus,
  type ConversationStateValue,
  type WebhookDeliveryStatusValue,
} from '@yallabroker/core';
import type { ChatCopy } from '@yallabroker/core/copy';

export type PillTone = 'neutral' | 'success' | 'gold' | 'danger' | 'vip';

export const CONVERSATION_STATE_TONE: Record<ConversationStateValue, PillTone> = {
  [ConversationState.AiActive]: 'success',
  [ConversationState.WaitingForHuman]: 'vip',
  [ConversationState.HumanActive]: 'gold',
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
