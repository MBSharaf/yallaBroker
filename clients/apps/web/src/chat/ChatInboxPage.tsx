import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  chatApi,
  CompanyType,
  ConversationState,
  errorMessage,
  formatDate,
  marketplace,
  type ConversationStateValue,
} from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { cn, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Bot, MessageSquare, Plus, Search, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { ChatContextSidebar } from './ChatContextSidebar';
import { CONVERSATION_STATE_TONE, conversationStateLabel } from './chatStyles';
import { ChatThreadPane } from './ChatThreadPane';
import { chatConversationsQuery, chatDetailQuery, useChatRealtime } from './queries';

export function ChatInboxPage() {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const user = useUser();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { conversationId: routeId } = useParams<{ conversationId?: string }>();

  const isDeveloper = user.companyType === CompanyType.Developer;
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState<ConversationStateValue | undefined>(undefined);
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [selectedDevId, setSelectedDevId] = useState('');

  const listQuery = useQuery(chatConversationsQuery({ state: stateFilter, search: search.trim() || undefined }));
  const activeId = routeId ?? listQuery.data?.items[0]?.id ?? null;

  const detailQuery = useQuery({
    ...chatDetailQuery(activeId ?? 'none'),
    enabled: !!activeId,
  });

  const developersQuery = useQuery({
    queryKey: ['marketplace', 'developers', 'chat-picker'],
    queryFn: () => marketplace.developers({ pageSize: 50 }),
    enabled: !isDeveloper && showNewPicker,
  });

  const startMutation = useMutation({
    mutationFn: (developerTenantId: string) => chatApi.startConversation({ developerTenantId }),
    onSuccess: (created) => {
      setShowNewPicker(false);
      setSelectedDevId('');
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      void navigate(`/portal/chat/${created.summary.id}`);
    },
  });

  const { typingUser } = useChatRealtime(activeId, import.meta.env.VITE_GITHUB_DEMO !== 'true');

  const filterChips: Array<{ value: ConversationStateValue | undefined; label: string }> = [
    { value: undefined, label: t.filters.all },
    { value: ConversationState.AiActive, label: t.filters.aiActive },
    { value: ConversationState.WaitingForHuman, label: t.filters.waiting },
    { value: ConversationState.HumanActive, label: t.filters.humanActive },
    { value: ConversationState.Closed, label: t.filters.closed },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* New Chat Picker (Brokerage only) */}
      {!isDeveloper && showNewPicker && (
        <GlassCard className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="chat-dev-select" className="mb-1 block text-xs font-semibold text-ink-soft">
              {t.pickDeveloperLabel}
            </label>
            <select
              id="chat-dev-select"
              value={selectedDevId}
              onChange={(e) => setSelectedDevId(e.target.value)}
              className="h-10 w-full rounded-xl border border-hairline bg-surface px-3 text-sm text-ink focus:border-emerald-deep focus:outline-none"
            >
              <option value="">{t.pickDeveloperLabel}</option>
              {(developersQuery.data?.items ?? []).map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.name} ({dev.visibleProjectsCount})
                </option>
              ))}
            </select>
          </div>
          <GlassButton
            size="sm"
            variant="primary"
            disabled={!selectedDevId || startMutation.isPending}
            onClick={() => startMutation.mutate(selectedDevId)}
          >
            <MessageSquare aria-hidden className="size-4" />
            {t.startConversationAction}
          </GlassButton>
          {startMutation.error && (
            <p role="alert" className="w-full text-xs text-rose-600">
              {errorMessage(startMutation.error, locale)}
            </p>
          )}
        </GlassCard>
      )}

      {/* 3-Pane ChatFlow Workspace */}
      <div className="grid gap-5 xl:grid-cols-[310px_minmax(0,1fr)_280px]">
        {/* Pane 1: Conversations List */}
        <GlassCard className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">{t.title}</h2>
            {!isDeveloper && can('broker_chat.send') && (
              <GlassButton size="sm" variant="primary" onClick={() => setShowNewPicker((v) => !v)}>
                <Plus aria-hidden className="size-4" />
                {t.newChatButton}
              </GlassButton>
            )}
          </div>

          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="h-9 w-full rounded-xl border border-hairline bg-surface pe-3 ps-9 text-xs text-ink placeholder:text-ink-soft focus:border-emerald-deep focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filterChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setStateFilter(chip.value)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-deep',
                  stateFilter === chip.value
                    ? 'bg-emerald-deep text-white'
                    : 'border border-hairline bg-surface-subtle text-ink-soft hover:text-ink',
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <QueryView query={listQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <div className="py-10 text-center">
                  <MessageSquare aria-hidden className="mx-auto size-8 text-ink-soft/40" />
                  <p className="mt-2 text-sm font-bold">{t.emptyListTitle}</p>
                  <p className="mt-1 text-xs text-ink-soft">{t.emptyListBody}</p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: 490 }}>
                  {page.items.map((item) => {
                    const isSelected = item.id === activeId;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void navigate(`/portal/chat/${item.id}`)}
                          className={cn(
                            'flex w-full flex-col gap-1.5 rounded-xl border p-3 text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-deep',
                            isSelected
                              ? 'border-emerald-deep bg-emerald-deep/10'
                              : 'border-hairline bg-surface hover:border-emerald-deep/50',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-extrabold">
                              {isDeveloper ? item.brokerageName : item.developerName}
                            </span>
                            {item.unreadCount > 0 && (
                              <span className="rounded-full bg-emerald-deep px-1.5 py-0.5 text-[10px] font-bold text-white">
                                {item.unreadCount}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-soft">
                            <span className="truncate">
                              {isDeveloper ? item.brokerDisplayName : (item.contextProjectName ?? item.assistantDisplayNameEn)}
                            </span>
                            <StatusPill tone={CONVERSATION_STATE_TONE[item.state]}>
                              {item.state === ConversationState.HumanActive ? (
                                <UserCheck aria-hidden className="size-3" />
                              ) : (
                                <Bot aria-hidden className="size-3" />
                              )}
                              {conversationStateLabel(item.state, t)}
                            </StatusPill>
                          </div>
                          {item.lastMessagePreview && (
                            <p className="line-clamp-1 text-[11px] text-ink-soft">
                              <bdi>{systemNoticeText(item.lastMessagePreview, locale)}</bdi>
                            </p>
                          )}
                          <span className="text-[10px] text-ink-soft">
                            {formatDate(item.lastMessageAtUtc, locale)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            }
          </QueryView>
        </GlassCard>

        {/* Pane 2: Active Conversation Thread */}
        {activeId ? (
          <QueryView query={detailQuery}>
            {(detail) => (
              <ChatThreadPane detail={detail} t={t} isDeveloper={isDeveloper} typingUser={typingUser} />
            )}
          </QueryView>
        ) : (
          <GlassCard className="flex min-h-[480px] flex-col items-center justify-center gap-3 text-center">
            <Bot aria-hidden className="size-10 text-emerald-deep" />
            <p className="max-w-sm text-sm text-ink-soft">{t.selectConversationPrompt}</p>
          </GlassCard>
        )}

        {/* Pane 3: Contextual Details, Takeover History & Shared Files */}
        {activeId && detailQuery.data ? (
          <ChatContextSidebar detail={detailQuery.data} t={t} isDeveloper={isDeveloper} />
        ) : (
          <GlassCard className="hidden xl:flex xl:flex-col xl:items-center xl:justify-center xl:text-center">
            <p className="text-xs text-ink-soft">{t.contextPanel.title}</p>
          </GlassCard>
        )}
      </div>
    </div>
  );
}
