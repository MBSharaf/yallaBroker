import {
  ChatMessageDeliveryStatus,
  ChatMessageType,
  ChatSenderType,
  ConversationState,
  UnitStatus,
  WebhookDeliveryStatus,
  type AiAgentConfig,
  type ChatMessage,
  type ChatAttachment,
  type ConversationDetail,
  type ConversationSummary,
  type DeveloperChatDashboard,
  type TakeoverLogItem,
  type WebhookDeliveryItem,
} from '@yallabroker/core';
import { SAMPLE_USERS, type SampleState } from './data';
import { done, json, problem } from './respond';
import { uploads } from './uploads';
import { BROKERAGES, OWN_DEVELOPER } from './seed';

const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

interface SampleChatStore {
  conversations: ConversationSummary[];
  messages: Record<string, ChatMessage[]>;
  takeovers: Record<string, TakeoverLogItem[]>;
  agentConfig: AiAgentConfig;
  deliveries: WebhookDeliveryItem[];
}

type Line = [from: 'broker' | 'ai' | 'human', text: string, minutesAgo: number];

function chat(
  number: number,
  broker: readonly [userId: string, name: string, company: { id: string; name: string }],
  unit: readonly [id: string, code: string] | null,
  state: ConversationSummary['state'],
  rating: number | null,
  lines: Line[],
) {
  const id = `conv-${number}`;
  const last = lines.at(-1);
  const human = state === ConversationState.HumanActive || state === ConversationState.Closed ? 'طارق نبيل' : null;
  const summary: ConversationSummary = {
    id, developerTenantId: OWN_DEVELOPER.id, developerName: OWN_DEVELOPER.name, brokerageTenantId: broker[2].id, brokerageName: broker[2].name, brokerUserId: broker[0], brokerDisplayName: broker[1],
    contextProjectId: 'p-palm-crest', contextProjectName: 'Palm Crest East', contextUnitId: unit?.[0] ?? null, contextUnitCode: unit?.[1] ?? null, state,
    assistantDisplayNameEn: 'Palm Crest assistant', assistantDisplayNameAr: 'مساعد بالم كريست', activeHumanEmployeeId: human ? 'u-sales-dir' : null, activeHumanDisplayName: human,
    takeoverStartedAtUtc: null, takeoverEndedAtUtc: null, escalationReason: state === ConversationState.WaitingForHuman ? 'البروكر طلب يكلم موظف' : null,
    lastMessagePreview: last?.[1] ?? null, lastMessageAtUtc: minsAgo(last?.[2] ?? 1), unreadCount: state === ConversationState.WaitingForHuman ? 1 : 0, brokerRating: rating, rowVersion: `c-${number}`,
  };
  const messages = lines.map(([from, textContent, minutes], index): ChatMessage => ({
    id: `m-${number}-${index}`, conversationId: id,
    senderType: from === 'broker' ? ChatSenderType.Broker : from === 'ai' ? ChatSenderType.AiAssistant : ChatSenderType.DeveloperHuman,
    senderUserId: from === 'broker' ? broker[0] : from === 'human' ? 'u-sales-dir' : null, senderDisplayName: from === 'broker' ? broker[1] : from === 'ai' ? 'مساعد بالم كريست' : 'طارق نبيل',
    messageType: ChatMessageType.Text, textContent, deliveryStatus: ChatMessageDeliveryStatus.Read, clientMessageId: null, inReplyToMessageId: null, attachments: [], referencedUnits: [],
    createdAtUtc: minsAgo(minutes), readByBrokerAtUtc: minsAgo(minutes), readByDeveloperAtUtc: minsAgo(minutes),
  }));
  return { summary, messages };
}

function createInitialChatStore(): SampleChatStore {
  const salma = ['u-brk-owner', 'سلمى منصور', BROKERAGES.nile] as const;
  const omar = ['u-brk-key', 'عمر فوزي', BROKERAGES.key] as const;
  const maha = ['u-brk-zayed', 'مها سامي', BROKERAGES.gate] as const;
  const all = [
    chat(1, salma, ['u-1', 'PC-A101'], ConversationState.WaitingForHuman, null, [
      ['broker', 'أهلًا، الوحدة PC-A101 لسه متاحة؟', 14],
      ['ai', 'أيوه متاحة. دي شقة غرفتين بتطل على الحديقة، والمقدم 10% والتقسيط على 8 سنين.', 14],
      ['broker', 'العميل عايز تقسيط على 9 سنين. محتاج أكلم حد من المبيعات.', 3],
      ['ai', 'تمام، بلّغت فريق المبيعات وحد منهم هيرد عليك هنا.', 3],
    ]),
    chat(2, omar, null, ConversationState.AiActive, null, [
      ['broker', 'إيه المتاح في الدور الرابع؟', 48],
      ['ai', 'فيه أكتر من وحدة متاحة في الدور الرابع. تحب 2 ولا 3 غرف؟', 47],
    ]),
    chat(3, maha, null, ConversationState.HumanActive, 4, [
      ['broker', 'ممكن نرتب معاينة يوم السبت؟', 190],
      ['human', 'أكيد، الساعة 12 مناسبة؟', 182],
      ['broker', 'مناسبة جدًا، شكرًا.', 180],
    ]),
    chat(4, salma, ['u-pc-b203', 'PC-B203'], ConversationState.Closed, 5, [
      ['broker', 'العميل موافق على السعر، إيه الخطوة الجاية؟', 4_400],
      ['human', 'سجّل العميل من هنا وهنجهز استمارة الحجز.', 4_390],
      ['broker', 'تم التسجيل.', 4_380],
    ]),
  ];
  return {
    conversations: all.map((item) => item.summary),
    messages: Object.fromEntries(all.map((item) => [item.summary.id, item.messages])),
    takeovers: {},
    agentConfig: {
      id: 'cfg-1',
      developerTenantId: 'c-palm-crest',
      assistantDisplayNameEn: 'Palm Crest assistant',
      assistantDisplayNameAr: 'مساعد بالم كريست',
      isEnabled: true,
      useBuiltInSandbox: true,
      agentKeyId: 'agt_palmcrest_01948d',
      hasHmacSecret: true,
      outboundWebhookUrl: null,
      timeoutSeconds: 10,
      maxRetryAttempts: 5,
      escalationKeywordsCsv: 'human,agent,sales,manager,discount,negotiate,موظف,بشري,مبيعات,تفاوض,خصم,حجز',
      credentialsRotatedAtUtc: minsAgo(1440),
      rowVersion: 'AQ==',
    },
    deliveries: [],
  };
}

const chatStore: SampleChatStore = createInitialChatStore();

export const waitingChats = () => chatStore.conversations.filter((c) => c.state === ConversationState.WaitingForHuman).length;

export function handleSampleChat(
  method: string,
  path: string,
  urlObj: URL,
  state: SampleState,
  body: Record<string, unknown>,
): Response | null {
  const isDev = state.persona === 'developer';
  const currentUser = SAMPLE_USERS[state.persona];
  if (state.persona === 'admin') return problem(403, 'ACCESS_FORBIDDEN');
  // A brokerage only sees its own chats.
  const mine = chatStore.conversations.filter((c) => isDev || c.brokerageTenantId === currentUser.companyId);
  const rated = chatStore.conversations.flatMap((c) => (c.brokerRating === null ? [] : [c.brokerRating]));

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
      averageRating: rated.length === 0 ? null : rated.reduce((sum, stars) => sum + stars, 0) / rated.length,
      ratingsCount: rated.length,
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
    const agentKeyId = `agt_${Math.random().toString(36).slice(2, 10)}`;
    chatStore.agentConfig = { ...chatStore.agentConfig, agentKeyId, credentialsRotatedAtUtc: rotatedAtUtc };
    return json({
      agentKeyId,
      webhookHmacSecretOnce: `${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`,
      rotatedAtUtc,
    });
  }

  if (method === 'GET' && path === '/chat/webhooks/deliveries') {
    return json({ items: chatStore.deliveries, totalCount: chatStore.deliveries.length, page: 1, pageSize: 30 });
  }

  const replayMatch = /^\/chat\/webhooks\/deliveries\/([^/]+)\/replay$/.exec(path);
  if (method === 'POST' && replayMatch) {
    const item = chatStore.deliveries.find((d) => d.id === replayMatch[1]);
    if (!item) return problem(404, 'WEBHOOK_DELIVERY_NOT_FOUND');
    item.status = WebhookDeliveryStatus.Succeeded;
    item.replayedCount += 1;
    item.lastHttpStatusCode = 200;
    item.completedAtUtc = new Date().toISOString();
    return json(item);
  }

  if (method === 'GET' && path === '/chat/conversations') {
    const stateParam = urlObj.searchParams.get('state');
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    let list = mine.toSorted((a, b) => (b.lastMessageAtUtc ?? '').localeCompare(a.lastMessageAtUtc ?? ''));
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

  const rateMatch = /^\/chat\/conversations\/([^/]+)\/rating$/.exec(path);
  if (method === 'PUT' && rateMatch) {
    const conv = mine.find((c) => c.id === rateMatch[1]);
    if (!conv) return problem(404, 'CONVERSATION_NOT_FOUND');
    conv.brokerRating = Number(body.stars);
    return json(conv);
  }
  if (path.endsWith('/typing')) return done();

  // A broker opens a chat about a project or a unit, or goes back to the one that is already open.
  if (method === 'POST' && path === '/chat/conversations') {
    const projectId = (body.projectId as string) ?? null;
    const unitId = (body.unitId as string) ?? null;
    const developer = [{ id: OWN_DEVELOPER.id, name: state.profile.companyName, projects: state.projects, units: state.units }, ...state.market].find((item) => item.id === body.developerTenantId);
    if (!developer) return problem(404, 'DEVELOPER_NOT_FOUND');
    const open = mine.find((c) => c.developerTenantId === developer.id && c.contextProjectId === projectId && c.contextUnitId === unitId && c.state !== ConversationState.Closed && c.state !== ConversationState.Archived);
    if (open) return json(detailFor(open));
    const project = developer.projects.find((item) => item.id === projectId);
    const unit = developer.units.find((item) => item.id === unitId);
    const created = chat(Date.now(), [currentUser.userId, currentUser.fullName, BROKERAGES.nile], unit ? [unit.id, unit.code] : null, ConversationState.AiActive, null, []);
    Object.assign(created.summary, { developerTenantId: developer.id, developerName: developer.name, contextProjectId: project?.id ?? null, contextProjectName: project?.name ?? null, lastMessageAtUtc: new Date().toISOString() });
    chatStore.conversations.unshift(created.summary);
    chatStore.messages[created.summary.id] = [];
    return json(detailFor(created.summary), 201);
  }

  const detailMatch = /^\/chat\/conversations\/([^/]+)$/.exec(path);
  if (method === 'GET' && detailMatch) {
    const conv = chatStore.conversations.find((c) => c.id === detailMatch[1]);
    return conv ? json(detailFor(conv)) : problem(404, 'CONVERSATION_NOT_FOUND');
  }

  const prepareMatch = /^\/chat\/conversations\/([^/]+)\/attachments\/prepare$/.exec(path);
  if (method === 'POST' && prepareMatch) return json(prepareFile(body), 201);
  const confirmMatch = /^\/chat\/conversations\/([^/]+)\/attachments\/([^/]+)\/confirm$/.exec(path);
  if (method === 'POST' && confirmMatch) {
    const file = files.get(confirmMatch[2] ?? '');
    if (!file) return problem(404, 'ATTACHMENT_NOT_FOUND');
    file.downloadUrl = uploads.get(file.id) ?? '';
    return json(file);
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
    if (!conv) return problem(404, 'CONVERSATION_NOT_FOUND');
    const text = typeof body.textContent === 'string' ? body.textContent.trim() : '';
    const now = new Date().toISOString();
    const attached = (Array.isArray(body.attachmentIds) ? body.attachmentIds : []).flatMap((id) => files.get(String(id)) ?? []);
    const msg: ChatMessage = {
      id: `m-${Date.now()}`,
      conversationId: convId,
      senderType: isDev ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker,
      senderUserId: currentUser.userId,
      senderDisplayName: currentUser.fullName,
      messageType: attached[0]?.attachmentKind ?? ChatMessageType.Text,
      textContent: text || null,
      deliveryStatus: ChatMessageDeliveryStatus.Delivered,
      clientMessageId: null,
      inReplyToMessageId: null,
      attachments: attached,
      referencedUnits: [],
      createdAtUtc: now,
      readByBrokerAtUtc: null,
      readByDeveloperAtUtc: null,
    };
    const nextList = [...(chatStore.messages[convId] ?? []), msg];
    chatStore.messages[convId] = nextList;
    conv.lastMessagePreview = text;
    conv.lastMessageAtUtc = now;

    // The assistant answers from the open units of the project that the chat is about.
    if (!isDev && conv.state === ConversationState.AiActive) {
      const wantsHuman = /human|manager|agent|موظف|حد من|مدير|مبيعات|تفاوض|خصم/i.test(text);
      const units = [...state.units, ...state.market.flatMap((item) => item.units)].filter((unit) => unit.projectId === conv.contextProjectId && unit.status === UnitStatus.Available);
      const rooms = /([1-6])\s*(غرف|غرفة|أوض|اوض|bed)/i.exec(text)?.[1];
      const matching = units.filter((unit) => (conv.contextUnitId && !rooms ? unit.id === conv.contextUnitId : !rooms || unit.bedrooms === Number(rooms)));
      const cheapest = matching.toSorted((a, b) => a.price - b.price)[0];
      const replyText = wantsHuman
        ? 'تمام، بلّغت فريق المبيعات وحد منهم هيرد عليك هنا.'
        : cheapest
          ? `الوحدة ${cheapest.code} متاحة في ${cheapest.projectName}: ${cheapest.areaSqm} متر${cheapest.bedrooms ? `، ${cheapest.bedrooms} غرف` : ''}، وسعرها ${cheapest.price.toLocaleString('en-US')} جنيه، والمقدم ${(cheapest.downPayment ?? 0).toLocaleString('en-US')} جنيه.`
          : 'مش لاقي وحدة متاحة بالمواصفات دي. تحب أبلّغ فريق المبيعات؟';
      if (wantsHuman) {
        conv.state = ConversationState.WaitingForHuman;
        conv.escalationReason = 'البروكر طلب يكلم موظف';
      }
      const aiMsg: ChatMessage = {
        id: `m-ai-${Date.now() + 1}`,
        conversationId: convId,
        senderType: ChatSenderType.AiAssistant,
        senderUserId: null,
        senderDisplayName: chatStore.agentConfig.assistantDisplayNameAr,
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
    if (!conv) return problem(404, 'CONVERSATION_NOT_FOUND');
    conv.state = ConversationState.WaitingForHuman;
    conv.escalationReason = typeof body.reason === 'string' && body.reason ? body.reason : 'البروكر طلب يكلم موظف';
    return json(conv);
  }

  const takeoverMatch = /^\/chat\/conversations\/([^/]+)\/takeover$/.exec(path);
  if (method === 'POST' && takeoverMatch) {
    const conv = chatStore.conversations.find((c) => c.id === takeoverMatch[1]);
    if (!conv) return problem(404, 'CONVERSATION_NOT_FOUND');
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
        textContent: `${currentUser.fullName} دخل المحادثة`,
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
    if (!conv) return problem(404, 'CONVERSATION_NOT_FOUND');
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
    if (!conv) return problem(404, 'CONVERSATION_NOT_FOUND');
    conv.state = closeMatch[2] === 'archive' ? ConversationState.Archived : ConversationState.Closed;
    return json(conv);
  }

  return null;
}

const files = new Map<string, ChatAttachment>();

/** The address where the browser puts a file for a chat. */
function prepareFile(body: Record<string, unknown>) {
  const id = `file-${Date.now()}`;
  const now = new Date().toISOString();
  const contentType = String(body.contentType);
  const attachmentKind = body.isVoiceNote ? ChatMessageType.VoiceNote : contentType.startsWith('image/') ? ChatMessageType.Image : ChatMessageType.Document;
  files.set(id, { id, messageId: null, fileName: String(body.fileName), contentType, sizeBytes: Number(body.sizeBytes), durationSeconds: Number(body.durationSeconds) || null, attachmentKind, downloadUrl: '', urlExpiresAtUtc: now, createdAtUtc: now });
  return { attachmentId: id, storageKey: id, uploadUrl: `/api/v1/upload/${id}`, method: 'PUT', expiresAtUtc: now, requiredHeaders: {} };
}

function detailFor(summary: ConversationSummary): ConversationDetail {
  return {
    summary,
    isAiAgentEnabled: chatStore.agentConfig.isEnabled,
    takeoverHistory: chatStore.takeovers[summary.id] ?? [],
    sharedAttachments: [],
  };
}
