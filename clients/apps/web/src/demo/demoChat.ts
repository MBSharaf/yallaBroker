import {
  ChatMessageDeliveryStatus,
  ChatMessageType,
  ChatSenderType,
  ConversationState,
  WebhookDeliveryStatus,
  type AiAgentConfig,
  type ChatMessage,
  type ConversationDetail,
  type ConversationSummary,
  type DeveloperChatDashboard,
  type TakeoverLogItem,
  type WebhookDeliveryItem,
} from '@yallabroker/core';
import { DEMO_USERS, type DemoState } from './demoData';

const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

interface DemoChatStore {
  conversations: ConversationSummary[];
  messages: Record<string, ChatMessage[]>;
  takeovers: Record<string, TakeoverLogItem[]>;
  agentConfig: AiAgentConfig;
  deliveries: WebhookDeliveryItem[];
}

function createInitialChatStore(): DemoChatStore {
  const conv1: ConversationSummary = {
    id: 'conv-demo-1',
    developerTenantId: 'c-palm-crest',
    developerName: 'Palm Crest Developments',
    brokerageTenantId: 'c-nile-horizon',
    brokerageName: 'Nile Horizon Properties',
    brokerUserId: 'u-brk-owner',
    brokerDisplayName: 'Salma Mansour',
    contextProjectId: 'p-palm-crest',
    contextProjectName: 'Palm Crest East',
    contextUnitId: 'u-1',
    contextUnitCode: 'PC-A101',
    state: ConversationState.AiActive,
    assistantDisplayNameEn: 'Palm Crest AI Assistant',
    assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
    activeHumanEmployeeId: null,
    activeHumanDisplayName: null,
    takeoverStartedAtUtc: null,
    takeoverEndedAtUtc: null,
    escalationReason: null,
    lastMessagePreview: 'Unit PC-A101 (165 sqm, 3 BR) is available at EGP 7,900,000 with 5% launch discount.',
    lastMessageAtUtc: minsAgo(6),
    unreadCount: 1,
    rowVersion: 'AQ==',
  };

  const conv2: ConversationSummary = {
    id: 'conv-demo-2',
    developerTenantId: 'c-palm-crest',
    developerName: 'Palm Crest Developments',
    brokerageTenantId: 'c-nile-horizon',
    brokerageName: 'Nile Horizon Properties',
    brokerUserId: 'u-brk-owner',
    brokerDisplayName: 'Salma Mansour',
    contextProjectId: 'p-palm-crest',
    contextProjectName: 'Palm Crest East',
    contextUnitId: null,
    contextUnitCode: null,
    state: ConversationState.WaitingForHuman,
    assistantDisplayNameEn: 'Palm Crest AI Assistant',
    assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
    activeHumanEmployeeId: null,
    activeHumanDisplayName: null,
    takeoverStartedAtUtc: null,
    takeoverEndedAtUtc: null,
    escalationReason: 'Client requested 9-year custom installment schedule on penthouse.',
    lastMessagePreview: 'I need to speak with a sales manager about a custom 9-year plan.',
    lastMessageAtUtc: minsAgo(2),
    unreadCount: 2,
    rowVersion: 'Ag==',
  };

  return {
    conversations: [conv2, conv1],
    messages: {
      'conv-demo-1': [
        {
          id: 'm-demo-1',
          conversationId: 'conv-demo-1',
          senderType: ChatSenderType.Broker,
          senderUserId: 'u-brk-owner',
          senderDisplayName: 'Salma Mansour',
          messageType: ChatMessageType.Text,
          textContent: 'Hello! What 3-bedroom units are available right now in Palm Crest East?',
          deliveryStatus: ChatMessageDeliveryStatus.Read,
          clientMessageId: null,
          inReplyToMessageId: null,
          attachments: [],
          referencedUnits: [],
          createdAtUtc: minsAgo(7),
          readByBrokerAtUtc: minsAgo(7),
          readByDeveloperAtUtc: minsAgo(6),
        },
        {
          id: 'm-demo-2',
          conversationId: 'conv-demo-1',
          senderType: ChatSenderType.AiAssistant,
          senderUserId: null,
          senderDisplayName: 'Palm Crest AI Assistant',
          messageType: ChatMessageType.Text,
          textContent:
            'From live authorized inventory: Unit PC-A101 (165 sqm, 3 BR) in Palm Crest East is available at EGP 7,900,000 with an active 5% launch discount (EGP 7,505,000).',
          deliveryStatus: ChatMessageDeliveryStatus.Delivered,
          clientMessageId: null,
          inReplyToMessageId: 'm-demo-1',
          attachments: [],
          referencedUnits: [
            {
              unitId: 'u-1',
              projectId: 'p-palm-crest',
              projectName: 'Palm Crest East',
              unitCode: 'PC-A101',
              price: 7_900_000,
              currencyCode: 'EGP',
              areaSqm: 165,
              bedrooms: 3,
              status: 1,
              isSummaryOnly: false,
            },
          ],
          createdAtUtc: minsAgo(6),
          readByBrokerAtUtc: null,
          readByDeveloperAtUtc: minsAgo(6),
        },
      ],
      'conv-demo-2': [
        {
          id: 'm-demo-3',
          conversationId: 'conv-demo-2',
          senderType: ChatSenderType.Broker,
          senderUserId: 'u-brk-owner',
          senderDisplayName: 'Salma Mansour',
          messageType: ChatMessageType.Text,
          textContent: 'I need to speak with a sales manager about a custom 9-year plan.',
          deliveryStatus: ChatMessageDeliveryStatus.Delivered,
          clientMessageId: null,
          inReplyToMessageId: null,
          attachments: [],
          referencedUnits: [],
          createdAtUtc: minsAgo(3),
          readByBrokerAtUtc: minsAgo(3),
          readByDeveloperAtUtc: null,
        },
        {
          id: 'm-demo-4',
          conversationId: 'conv-demo-2',
          senderType: ChatSenderType.AiAssistant,
          senderUserId: null,
          senderDisplayName: 'Palm Crest AI Assistant',
          messageType: ChatMessageType.Text,
          textContent:
            'Understood! I escalated this conversation to a Palm Crest sales advisor. A team member will take over shortly.',
          deliveryStatus: ChatMessageDeliveryStatus.Delivered,
          clientMessageId: null,
          inReplyToMessageId: 'm-demo-3',
          attachments: [],
          referencedUnits: [],
          createdAtUtc: minsAgo(2),
          readByBrokerAtUtc: null,
          readByDeveloperAtUtc: null,
        },
      ],
    },
    takeovers: {},
    agentConfig: {
      id: 'cfg-demo-1',
      developerTenantId: 'c-palm-crest',
      assistantDisplayNameEn: 'Palm Crest AI Assistant',
      assistantDisplayNameAr: 'مساعد بالم كريست الذكي',
      isEnabled: true,
      useBuiltInSandbox: true,
      agentKeyId: 'agt_dev_demo_palmcrest_01948d',
      hasHmacSecret: true,
      outboundWebhookUrl: null,
      timeoutSeconds: 10,
      maxRetryAttempts: 5,
      escalationKeywordsCsv: 'human,agent,sales,manager,discount,negotiate,موظف,بشري,مبيعات,تفاوض,خصم,حجز',
      credentialsRotatedAtUtc: minsAgo(1440),
      rowVersion: 'AQ==',
    },
    deliveries: [
      {
        id: 'wh-demo-1',
        developerTenantId: 'c-palm-crest',
        eventId: 'evt-demo-1',
        eventType: 'chat.message.received',
        conversationId: 'conv-demo-1',
        correlationId: 'corr-demo-1',
        idempotencyKey: 'msg_m-demo-1',
        targetUrl: 'sandbox://developer/palmcrest/agent',
        status: WebhookDeliveryStatus.Succeeded,
        attemptCount: 1,
        maxAttempts: 5,
        lastHttpStatusCode: 200,
        lastLatencyMs: 42,
        lastError: null,
        nextRetryAtUtc: null,
        lastAttemptAtUtc: minsAgo(6),
        completedAtUtc: minsAgo(6),
        replayedCount: 0,
        createdAtUtc: minsAgo(6),
      },
      {
        id: 'wh-demo-2',
        developerTenantId: 'c-palm-crest',
        eventId: 'evt-demo-2',
        eventType: 'chat.message.received',
        conversationId: 'conv-demo-2',
        correlationId: 'corr-demo-2',
        idempotencyKey: 'msg_m-demo-3',
        targetUrl: 'sandbox://developer/palmcrest/agent',
        status: WebhookDeliveryStatus.Succeeded,
        attemptCount: 1,
        maxAttempts: 5,
        lastHttpStatusCode: 200,
        lastLatencyMs: 38,
        lastError: null,
        nextRetryAtUtc: null,
        lastAttemptAtUtc: minsAgo(2),
        completedAtUtc: minsAgo(2),
        replayedCount: 0,
        createdAtUtc: minsAgo(2),
      },
    ],
  };
}

let chatStore: DemoChatStore = createInitialChatStore();

export function resetDemoChat() {
  chatStore = createInitialChatStore();
}

const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export function handleDemoChat(
  method: string,
  path: string,
  urlObj: URL,
  state: DemoState,
  body: Record<string, unknown>,
): Response | null {
  const isDev = state.persona === 'developer';
  const currentUser = DEMO_USERS[state.persona];

  if (method === 'GET' && path === '/chat/developer/dashboard') {
    const kpis = {
      totalConversations: chatStore.conversations.length,
      newLast24Hours: chatStore.conversations.length,
      aiActiveCount: chatStore.conversations.filter((c) => c.state === ConversationState.AiActive).length,
      waitingForHumanCount: chatStore.conversations.filter((c) => c.state === ConversationState.WaitingForHuman).length,
      humanActiveCount: chatStore.conversations.filter((c) => c.state === ConversationState.HumanActive).length,
      closedCount: chatStore.conversations.filter((c) => c.state === ConversationState.Closed).length,
      archivedCount: chatStore.conversations.filter((c) => c.state === ConversationState.Archived).length,
    };
    const dashboard: DeveloperChatDashboard = {
      kpis,
      isAiAgentEnabled: chatStore.agentConfig.isEnabled,
      useBuiltInSandbox: chatStore.agentConfig.useBuiltInSandbox,
      assistantDisplayNameEn: chatStore.agentConfig.assistantDisplayNameEn,
      assistantDisplayNameAr: chatStore.agentConfig.assistantDisplayNameAr,
      webhookSucceededLast24h: chatStore.deliveries.filter((d) => d.status === WebhookDeliveryStatus.Succeeded).length,
      webhookRetryingCount: chatStore.deliveries.filter((d) => d.status === WebhookDeliveryStatus.Retrying).length,
      webhookDeadLetterCount: chatStore.deliveries.filter((d) => d.status === WebhookDeliveryStatus.DeadLetter).length,
      attentionQueue: chatStore.conversations.filter(
        (c) => c.state === ConversationState.WaitingForHuman || c.state === ConversationState.HumanActive,
      ),
    };
    return json(dashboard);
  }

  if (method === 'GET' && path === '/chat/agent-config') {
    return json(chatStore.agentConfig);
  }

  if (method === 'PUT' && path === '/chat/agent-config') {
    chatStore.agentConfig = {
      ...chatStore.agentConfig,
      assistantDisplayNameEn: String(body.assistantDisplayNameEn ?? chatStore.agentConfig.assistantDisplayNameEn),
      assistantDisplayNameAr: String(body.assistantDisplayNameAr ?? chatStore.agentConfig.assistantDisplayNameAr),
      isEnabled: Boolean(body.isEnabled ?? chatStore.agentConfig.isEnabled),
      useBuiltInSandbox: Boolean(body.useBuiltInSandbox ?? chatStore.agentConfig.useBuiltInSandbox),
      outboundWebhookUrl: body.outboundWebhookUrl ? String(body.outboundWebhookUrl) : null,
      timeoutSeconds: Number(body.timeoutSeconds ?? chatStore.agentConfig.timeoutSeconds),
      maxRetryAttempts: Number(body.maxRetryAttempts ?? chatStore.agentConfig.maxRetryAttempts),
      escalationKeywordsCsv: String(body.escalationKeywordsCsv ?? chatStore.agentConfig.escalationKeywordsCsv),
      rowVersion: `v-${Date.now()}`,
    };
    return json(chatStore.agentConfig);
  }

  if (method === 'POST' && path === '/chat/agent-config/rotate-credentials') {
    const rotatedAtUtc = new Date().toISOString();
    const agentKeyId = `agt_dev_demo_${Math.random().toString(36).slice(2, 10)}`;
    chatStore.agentConfig = { ...chatStore.agentConfig, agentKeyId, credentialsRotatedAtUtc: rotatedAtUtc };
    return json({
      agentKeyId,
      webhookHmacSecretOnce: `demo_256bit_${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`,
      rotatedAtUtc,
    });
  }

  if (method === 'GET' && path === '/chat/webhooks/deliveries') {
    return json({ items: chatStore.deliveries, totalCount: chatStore.deliveries.length, page: 1, pageSize: 30 });
  }

  const replayMatch = /^\/chat\/webhooks\/deliveries\/([^/]+)\/replay$/.exec(path);
  if (method === 'POST' && replayMatch) {
    const item = chatStore.deliveries.find((d) => d.id === replayMatch[1]);
    if (!item) return json({ errorCode: 'WEBHOOK_DELIVERY_NOT_FOUND' }, 404);
    item.status = WebhookDeliveryStatus.Succeeded;
    item.replayedCount += 1;
    item.lastHttpStatusCode = 200;
    item.completedAtUtc = new Date().toISOString();
    return json(item);
  }

  if (method === 'GET' && path === '/chat/conversations') {
    const stateParam = urlObj.searchParams.get('state');
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    let list = [...chatStore.conversations];
    if (stateParam) {
      list = list.filter((c) => c.state === Number(stateParam));
    }
    if (search) {
      list = list.filter(
        (c) =>
          c.developerName.toLowerCase().includes(search) ||
          c.brokerageName.toLowerCase().includes(search) ||
          (c.contextProjectName ?? '').toLowerCase().includes(search) ||
          (c.lastMessagePreview ?? '').toLowerCase().includes(search),
      );
    }
    return json({ items: list, totalCount: list.length, page: 1, pageSize: 50 });
  }

  if (method === 'POST' && path === '/chat/conversations') {
    const existing = chatStore.conversations[0];
    if (existing) {
      return json(detailFor(existing));
    }
  }

  const detailMatch = /^\/chat\/conversations\/([^/]+)$/.exec(path);
  if (method === 'GET' && detailMatch) {
    const conv = chatStore.conversations.find((c) => c.id === detailMatch[1]);
    return conv ? json(detailFor(conv)) : json({ errorCode: 'CONVERSATION_NOT_FOUND' }, 404);
  }

  const msgMatch = /^\/chat\/conversations\/([^/]+)\/messages$/.exec(path);
  if (method === 'GET' && msgMatch) {
    const convId = msgMatch[1] ?? '';
    const items = chatStore.messages[convId] ?? [];
    return json({ items, totalCount: items.length, page: 1, pageSize: 80, hasNextPage: false });
  }

  if (method === 'POST' && msgMatch) {
    const convId = msgMatch[1] ?? '';
    const conv = chatStore.conversations.find((c) => c.id === convId);
    if (!conv) return json({ errorCode: 'CONVERSATION_NOT_FOUND' }, 404);
    const text = typeof body.textContent === 'string' ? body.textContent.trim() : '';
    const now = new Date().toISOString();
    const msg: ChatMessage = {
      id: `m-${Date.now()}`,
      conversationId: convId,
      senderType: isDev ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker,
      senderUserId: currentUser.userId,
      senderDisplayName: currentUser.fullName,
      messageType: ChatMessageType.Text,
      textContent: text,
      deliveryStatus: ChatMessageDeliveryStatus.Delivered,
      clientMessageId: null,
      inReplyToMessageId: null,
      attachments: [],
      referencedUnits: [],
      createdAtUtc: now,
      readByBrokerAtUtc: null,
      readByDeveloperAtUtc: null,
    };
    const nextList = [...(chatStore.messages[convId] ?? []), msg];
    chatStore.messages[convId] = nextList;
    conv.lastMessagePreview = text;
    conv.lastMessageAtUtc = now;

    // Live Demo AI Sandbox reply when broker chats while AI_Active
    if (!isDev && conv.state === ConversationState.AiActive) {
      const wantsHuman = /human|manager|agent|موظف|بشري|تفاوض/i.test(text);
      const replyText = wantsHuman
        ? 'Escalated to a Palm Crest human sales advisor! A team member will take over shortly.'
        : 'From live authorized inventory: Palm Crest East currently has Unit PC-A101 (165 sqm, 3 BR) at EGP 7,900,000 with 10% down over 8 years.';
      if (wantsHuman) {
        conv.state = ConversationState.WaitingForHuman;
        conv.escalationReason = 'Broker requested human advisor';
      }
      const aiMsg: ChatMessage = {
        id: `m-ai-${Date.now() + 1}`,
        conversationId: convId,
        senderType: ChatSenderType.AiAssistant,
        senderUserId: null,
        senderDisplayName: chatStore.agentConfig.assistantDisplayNameEn,
        messageType: ChatMessageType.Text,
        textContent: replyText,
        deliveryStatus: ChatMessageDeliveryStatus.Delivered,
        clientMessageId: null,
        inReplyToMessageId: msg.id,
        attachments: [],
        referencedUnits: [],
        createdAtUtc: new Date(Date.now() + 500).toISOString(),
        readByBrokerAtUtc: null,
        readByDeveloperAtUtc: null,
      };
      nextList.push(aiMsg);
      conv.lastMessagePreview = replyText;
    }

    return json(msg);
  }

  const readMatch = /^\/chat\/conversations\/([^/]+)\/read$/.exec(path);
  if (method === 'POST' && readMatch) {
    const conv = chatStore.conversations.find((c) => c.id === readMatch[1]);
    if (conv) conv.unreadCount = 0;
    return json(undefined, 204);
  }

  const escalateMatch = /^\/chat\/conversations\/([^/]+)\/escalate$/.exec(path);
  if (method === 'POST' && escalateMatch) {
    const conv = chatStore.conversations.find((c) => c.id === escalateMatch[1]);
    if (!conv) return json({ errorCode: 'CONVERSATION_NOT_FOUND' }, 404);
    conv.state = ConversationState.WaitingForHuman;
    conv.escalationReason = typeof body.reason === 'string' && body.reason ? body.reason : 'Broker requested human advisor';
    return json(conv);
  }

  const takeoverMatch = /^\/chat\/conversations\/([^/]+)\/takeover$/.exec(path);
  if (method === 'POST' && takeoverMatch) {
    const conv = chatStore.conversations.find((c) => c.id === takeoverMatch[1]);
    if (!conv) return json({ errorCode: 'CONVERSATION_NOT_FOUND' }, 404);
    const now = new Date().toISOString();
    conv.state = ConversationState.HumanActive;
    conv.activeHumanEmployeeId = currentUser.userId;
    conv.activeHumanDisplayName = currentUser.fullName;
    conv.takeoverStartedAtUtc = now;
    conv.takeoverEndedAtUtc = null;
    chatStore.takeovers[conv.id] = [
      {
        id: `tk-${Date.now()}`,
        employeeUserId: currentUser.userId,
        employeeDisplayName: currentUser.fullName,
        startedAtUtc: now,
        endedAtUtc: null,
        handbackReason: null,
      },
      ...(chatStore.takeovers[conv.id] ?? []),
    ];
    chatStore.messages[conv.id] = [
      ...(chatStore.messages[conv.id] ?? []),
      {
        id: `m-sys-${Date.now()}`,
        conversationId: conv.id,
        senderType: ChatSenderType.System,
        senderUserId: currentUser.userId,
        senderDisplayName: currentUser.fullName,
        messageType: ChatMessageType.SystemNotice,
        textContent: `${currentUser.fullName} joined the conversation (Human Advisor).`,
        deliveryStatus: ChatMessageDeliveryStatus.Delivered,
        clientMessageId: null,
        inReplyToMessageId: null,
        attachments: [],
        referencedUnits: [],
        createdAtUtc: now,
        readByBrokerAtUtc: null,
        readByDeveloperAtUtc: null,
      },
    ];
    return json(conv);
  }

  const handbackMatch = /^\/chat\/conversations\/([^/]+)\/handback$/.exec(path);
  if (method === 'POST' && handbackMatch) {
    const conv = chatStore.conversations.find((c) => c.id === handbackMatch[1]);
    if (!conv) return json({ errorCode: 'CONVERSATION_NOT_FOUND' }, 404);
    const now = new Date().toISOString();
    conv.state = ConversationState.AiActive;
    conv.activeHumanEmployeeId = null;
    conv.activeHumanDisplayName = null;
    conv.takeoverEndedAtUtc = now;
    const logs = chatStore.takeovers[conv.id] ?? [];
    if (logs[0] && !logs[0].endedAtUtc) logs[0].endedAtUtc = now;
    return json(conv);
  }

  const closeMatch = /^\/chat\/conversations\/([^/]+)\/(close|archive)$/.exec(path);
  if (method === 'POST' && closeMatch) {
    const conv = chatStore.conversations.find((c) => c.id === closeMatch[1]);
    if (!conv) return json({ errorCode: 'CONVERSATION_NOT_FOUND' }, 404);
    conv.state = closeMatch[2] === 'archive' ? ConversationState.Archived : ConversationState.Closed;
    return json(conv);
  }

  return null;
}

function detailFor(summary: ConversationSummary): ConversationDetail {
  return {
    summary,
    isAiAgentEnabled: chatStore.agentConfig.isEnabled,
    takeoverHistory: chatStore.takeovers[summary.id] ?? [],
    sharedAttachments: [],
  };
}
