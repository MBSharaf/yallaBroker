import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr';
import { api, query, resolveUrl } from './client';
import type { Page } from './admin';

export const ConversationState = {
  AiActive: 1,
  WaitingForHuman: 2,
  HumanActive: 3,
  Closed: 4,
  Archived: 5,
} as const;

export type ConversationStateValue = (typeof ConversationState)[keyof typeof ConversationState];

export const ChatSenderType = {
  Broker: 1,
  AiAssistant: 2,
  DeveloperHuman: 3,
  System: 4,
} as const;

export type ChatSenderTypeValue = (typeof ChatSenderType)[keyof typeof ChatSenderType];

export const ChatMessageType = {
  Text: 1,
  Image: 2,
  Audio: 3,
  VoiceNote: 4,
  Document: 5,
  Video: 6,
  SystemNotice: 7,
} as const;

export type ChatMessageTypeValue = (typeof ChatMessageType)[keyof typeof ChatMessageType];

export const ChatMessageDeliveryStatus = {
  Sent: 1,
  Delivered: 2,
  Read: 3,
  Suppressed: 4,
} as const;

export type ChatMessageDeliveryStatusValue =
  (typeof ChatMessageDeliveryStatus)[keyof typeof ChatMessageDeliveryStatus];

export const WebhookDeliveryStatus = {
  Pending: 1,
  Succeeded: 2,
  Retrying: 3,
  FailedPermanent: 4,
  DeadLetter: 5,
} as const;

export type WebhookDeliveryStatusValue =
  (typeof WebhookDeliveryStatus)[keyof typeof WebhookDeliveryStatus];

export interface ConversationSummary {
  id: string;
  developerTenantId: string;
  developerName: string;
  brokerageTenantId: string;
  brokerageName: string;
  brokerUserId: string;
  brokerDisplayName: string;
  contextProjectId: string | null;
  contextProjectName: string | null;
  contextUnitId: string | null;
  contextUnitCode: string | null;
  state: ConversationStateValue;
  assistantDisplayNameEn: string;
  assistantDisplayNameAr: string;
  activeHumanEmployeeId: string | null;
  activeHumanDisplayName: string | null;
  takeoverStartedAtUtc: string | null;
  takeoverEndedAtUtc: string | null;
  escalationReason: string | null;
  lastMessagePreview: string | null;
  lastMessageAtUtc: string;
  unreadCount: number;
  rowVersion: string;
}

export interface TakeoverLogItem {
  id: string;
  employeeUserId: string;
  employeeDisplayName: string;
  startedAtUtc: string;
  endedAtUtc: string | null;
  handbackReason: string | null;
}

export interface ChatAttachment {
  id: string;
  messageId: string | null;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  durationSeconds: number | null;
  attachmentKind: ChatMessageTypeValue;
  downloadUrl: string;
  urlExpiresAtUtc: string;
  createdAtUtc: string;
}

export interface ReferencedUnitPreview {
  unitId: string;
  projectId: string;
  projectName: string;
  unitCode: string | null;
  price: number;
  currencyCode: string;
  areaSqm: number;
  bedrooms: number | null;
  status: number;
  isSummaryOnly: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderType: ChatSenderTypeValue;
  senderUserId: string | null;
  senderDisplayName: string;
  messageType: ChatMessageTypeValue;
  textContent: string | null;
  deliveryStatus: ChatMessageDeliveryStatusValue;
  clientMessageId: string | null;
  inReplyToMessageId: string | null;
  attachments: ChatAttachment[];
  referencedUnits: ReferencedUnitPreview[];
  createdAtUtc: string;
  readByBrokerAtUtc: string | null;
  readByDeveloperAtUtc: string | null;
}

export interface ConversationDetail {
  summary: ConversationSummary;
  isAiAgentEnabled: boolean;
  takeoverHistory: TakeoverLogItem[];
  sharedAttachments: ChatAttachment[];
}

export interface PrepareChatAttachmentPayload {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  durationSeconds?: number | null;
  isVoiceNote?: boolean;
}

export interface PrepareChatAttachmentResponse {
  attachmentId: string;
  storageKey: string;
  uploadUrl: string;
  method: string;
  expiresAtUtc: string;
  requiredHeaders: Record<string, string>;
}

export interface StartConversationPayload {
  developerTenantId: string;
  projectId?: string | null;
  unitId?: string | null;
  initialMessage?: string | null;
}

export interface SendChatMessagePayload {
  messageType?: ChatMessageTypeValue;
  textContent?: string | null;
  attachmentIds?: string[] | null;
  clientMessageId?: string | null;
  inReplyToMessageId?: string | null;
  autoTakeover?: boolean;
}

export interface DeveloperChatKpis {
  totalConversations: number;
  newLast24Hours: number;
  aiActiveCount: number;
  waitingForHumanCount: number;
  humanActiveCount: number;
  closedCount: number;
  archivedCount: number;
}

export interface DeveloperChatDashboard {
  kpis: DeveloperChatKpis;
  isAiAgentEnabled: boolean;
  useBuiltInSandbox: boolean;
  assistantDisplayNameEn: string;
  assistantDisplayNameAr: string;
  webhookSucceededLast24h: number;
  webhookRetryingCount: number;
  webhookDeadLetterCount: number;
  attentionQueue: ConversationSummary[];
}

export interface AiAgentConfig {
  id: string;
  developerTenantId: string;
  assistantDisplayNameEn: string;
  assistantDisplayNameAr: string;
  isEnabled: boolean;
  useBuiltInSandbox: boolean;
  agentKeyId: string;
  hasHmacSecret: boolean;
  outboundWebhookUrl: string | null;
  timeoutSeconds: number;
  maxRetryAttempts: number;
  escalationKeywordsCsv: string;
  credentialsRotatedAtUtc: string;
  rowVersion: string;
}

export interface UpdateAiAgentConfigPayload {
  assistantDisplayNameEn: string;
  assistantDisplayNameAr: string;
  isEnabled: boolean;
  useBuiltInSandbox: boolean;
  outboundWebhookUrl?: string | null;
  timeoutSeconds?: number;
  maxRetryAttempts?: number;
  escalationKeywordsCsv?: string | null;
}

export interface RotateAiAgentCredentialsResponse {
  agentKeyId: string;
  webhookHmacSecretOnce: string;
  rotatedAtUtc: string;
}

export interface WebhookDeliveryItem {
  id: string;
  developerTenantId: string;
  eventId: string;
  eventType: string;
  conversationId: string | null;
  correlationId: string;
  idempotencyKey: string;
  targetUrl: string;
  status: WebhookDeliveryStatusValue;
  attemptCount: number;
  maxAttempts: number;
  lastHttpStatusCode: number | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  nextRetryAtUtc: string | null;
  lastAttemptAtUtc: string | null;
  completedAtUtc: string | null;
  replayedCount: number;
  createdAtUtc: string;
}

export interface ChatTypingEvent {
  conversationId: string;
  senderType: ChatSenderTypeValue;
  displayName: string;
  isTyping: boolean;
  occurredAtUtc: string;
}

export interface ChatStateChangedEvent {
  conversationId: string;
  state: ConversationStateValue;
  activeHumanEmployeeId: string | null;
  activeHumanDisplayName: string | null;
  takeoverStartedAtUtc: string | null;
  takeoverEndedAtUtc: string | null;
  escalationReason: string | null;
  occurredAtUtc: string;
}

export const chatApi = {
  startConversation: (payload: StartConversationPayload) =>
    api.post<ConversationDetail>('/chat/conversations', payload),

  listConversations: (params?: {
    state?: ConversationStateValue;
    developerId?: string;
    projectId?: string;
    search?: string;
    unreadOnly?: boolean;
    page?: number;
    pageSize?: number;
  }) =>
    api.get<Page<ConversationSummary>>(
      `/chat/conversations${query({
        state: params?.state,
        developerId: params?.developerId,
        projectId: params?.projectId,
        search: params?.search,
        unreadOnly: params?.unreadOnly ? true : undefined,
        page: params?.page,
        pageSize: params?.pageSize,
      })}`,
    ),

  getConversation: (conversationId: string) =>
    api.get<ConversationDetail>(`/chat/conversations/${conversationId}`),

  listMessages: (conversationId: string, params?: { page?: number; pageSize?: number }) =>
    api.get<Page<ChatMessage>>(
      `/chat/conversations/${conversationId}/messages${query({
        page: params?.page,
        pageSize: params?.pageSize,
      })}`,
    ),

  sendMessage: (conversationId: string, payload: SendChatMessagePayload) =>
    api.post<ChatMessage>(`/chat/conversations/${conversationId}/messages`, payload),

  prepareAttachment: (conversationId: string, payload: PrepareChatAttachmentPayload) =>
    api.post<PrepareChatAttachmentResponse>(
      `/chat/conversations/${conversationId}/attachments/prepare`,
      payload,
    ),

  confirmAttachment: (conversationId: string, attachmentId: string) =>
    api.post<ChatAttachment>(
      `/chat/conversations/${conversationId}/attachments/${attachmentId}/confirm`,
    ),

  markRead: (conversationId: string) => api.post(`/chat/conversations/${conversationId}/read`),

  sendTyping: (conversationId: string, isTyping: boolean) =>
    api.post(`/chat/conversations/${conversationId}/typing`, { isTyping }),

  requestHumanEscalation: (conversationId: string, reason?: string) =>
    api.post<ConversationSummary>(`/chat/conversations/${conversationId}/escalate`, {
      reason: reason?.trim() || null,
    }),

  takeover: (conversationId: string, rowVersion?: string) =>
    api.post<ConversationSummary>(`/chat/conversations/${conversationId}/takeover`, {
      rowVersion: rowVersion || null,
    }),

  handbackToAi: (conversationId: string, reason?: string) =>
    api.post<ConversationSummary>(`/chat/conversations/${conversationId}/handback`, {
      reason: reason?.trim() || null,
    }),

  closeConversation: (conversationId: string) =>
    api.post<ConversationSummary>(`/chat/conversations/${conversationId}/close`),

  archiveConversation: (conversationId: string) =>
    api.post<ConversationSummary>(`/chat/conversations/${conversationId}/archive`),

  developerDashboard: () => api.get<DeveloperChatDashboard>('/chat/developer/dashboard'),

  getAgentConfig: () => api.get<AiAgentConfig>('/chat/agent-config'),

  updateAgentConfig: (payload: UpdateAiAgentConfigPayload) =>
    api.put<AiAgentConfig>('/chat/agent-config', payload),

  rotateAgentCredentials: () =>
    api.post<RotateAiAgentCredentialsResponse>('/chat/agent-config/rotate-credentials'),

  listWebhookDeliveries: (params?: {
    status?: WebhookDeliveryStatusValue;
    conversationId?: string;
    developerTenantId?: string;
    page?: number;
    pageSize?: number;
  }) =>
    api.get<Page<WebhookDeliveryItem>>(
      `/chat/webhooks/deliveries${query({
        status: params?.status,
        conversationId: params?.conversationId,
        developerTenantId: params?.developerTenantId,
        page: params?.page,
        pageSize: params?.pageSize,
      })}`,
    ),

  replayWebhookDelivery: (deliveryId: string) =>
    api.post<WebhookDeliveryItem>(`/chat/webhooks/deliveries/${deliveryId}/replay`),
};

export interface ChatHubOptions {
  conversationId?: string | null;
  onMessage?: (message: ChatMessage) => void;
  onTyping?: (event: ChatTypingEvent) => void;
  onStateChanged?: (event: ChatStateChangedEvent) => void;
  onConversationUpdated?: (conversationId: string) => void;
  accessTokenFactory?: () => string | Promise<string>;
}

/**
 * Starts a resilient SignalR connection to `/hubs/chat` (Web cookie or Mobile Bearer token)
 * and joins the requested conversation group cleanly.
 */
export function connectChatHub(options: ChatHubOptions): () => void {
  let active = true;
  let connection: HubConnection | null = null;

  try {
    const hubUrl = resolveUrl('/hubs/chat');
    connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        ...(options.accessTokenFactory
          ? { accessTokenFactory: options.accessTokenFactory, withCredentials: false }
          : { withCredentials: true }),
      })
      .withAutomaticReconnect([0, 2000, 5000, 15000, 30000])
      .configureLogging(LogLevel.None)
      .build();

    if (options.onMessage) connection.on('MessageReceived', options.onMessage);
    if (options.onTyping) connection.on('TypingChanged', options.onTyping);
    if (options.onStateChanged) connection.on('ConversationStateChanged', options.onStateChanged);
    if (options.onConversationUpdated) connection.on('ConversationUpdated', options.onConversationUpdated);

    const joinActiveRoom = () => {
      if (active && connection && options.conversationId && connection.state === HubConnectionState.Connected) {
        void connection.invoke('JoinConversation', options.conversationId).catch(() => undefined);
      }
    };

    connection.onreconnected(joinActiveRoom);

    void connection
      .start()
      .then(joinActiveRoom)
      .catch(() => {
        // Offline or GitHub Demo mode — TanStack Query polling keeps UI responsive cleanly.
      });
  } catch {
    // Transport not configured (e.g. unit tests)
  }

  return () => {
    active = false;
    if (connection && connection.state !== HubConnectionState.Disconnected) {
      if (options.conversationId && connection.state === HubConnectionState.Connected) {
        void connection.invoke('LeaveConversation', options.conversationId).catch(() => undefined);
      }
      void connection.stop().catch(() => undefined);
    }
  };
}
