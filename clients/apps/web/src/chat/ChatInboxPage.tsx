import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  chatApi,
  CompanyType,
  ConversationState,
  errorMessage,
  formatAgo,
  marketplace,
  type ConversationStateValue,
} from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { Avatar, cn, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { ArrowRight, Bot, MessageSquare, Plus, Search } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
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

  const { typingUser } = useChatRealtime(activeId, import.meta.env.VITE_SAMPLE_DATA !== 'true');

  const filterChips: Array<{ value: ConversationStateValue | undefined; label: string }> = [
    { value: undefined, label: t.filters.all },
    { value: ConversationState.AiActive, label: t.filters.aiActive },
    { value: ConversationState.WaitingForHuman, label: t.filters.waiting },
    { value: ConversationState.HumanActive, label: t.filters.humanActive },
    { value: ConversationState.Closed, label: t.filters.closed },
  ];

  return (
    <div className="s-row">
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
            busy={startMutation.isPending} disabled={!selectedDevId}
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

      {/* On a phone the list and the open conversation are two steps, not one long page. */}
      <div className="s-row s-chat">
        <GlassCard className={cn('flex-col gap-3 self-start p-3!', routeId ? 'hidden md:flex' : 'flex')}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="s-h2 ps-2">{t.title}</h2>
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
                aria-pressed={stateFilter === chip.value}
                className="s-pill s-sm"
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
                  <p className="mt-2 text-sm font-semibold">{t.emptyListTitle}</p>
                  <p className="mt-1 text-xs text-ink-soft">{t.emptyListBody}</p>
                </div>
              ) : (
                <ul className="s-list max-h-[34rem] overflow-y-auto">
                  {page.items.map((item) => (
                    <li key={item.id} className="s-list">
                      <button
                        type="button"
                        aria-current={item.id === activeId ? 'true' : undefined}
                        onClick={() => void navigate(`/portal/chat/${item.id}`)}
                      >
                        <Avatar name={isDeveloper ? item.brokerDisplayName : item.developerName} />
                        <span className="min-w-0 flex-1 font-medium">
                          <bdi className="block truncate">{isDeveloper ? item.brokerDisplayName : item.developerName}</bdi>
                          <small className="truncate">
                            <bdi>{systemNoticeText(item.lastMessagePreview ?? item.contextProjectName ?? '', locale)}</bdi>
                          </small>
                          <small>{formatAgo(item.lastMessageAtUtc, locale)}</small>
                        </span>
                        <span className="grid justify-items-end gap-1">
                          <StatusPill tone={CONVERSATION_STATE_TONE[item.state]}>{conversationStateLabel(item.state, t)}</StatusPill>
                          {item.unreadCount > 0 && (
                            <StatusPill tone="vip" className="tabular-nums">{item.unreadCount}</StatusPill>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryView>
        </GlassCard>

        {activeId ? (
          <div className={cn('min-w-0', !routeId && 'hidden md:block')}>
            <Link to="/portal/chat" className="s-pill s-sm mb-3 md:hidden!">
              <ArrowRight aria-hidden className="size-4 ltr:rotate-180" />
              {t.title}
            </Link>
            <QueryView query={detailQuery} shape="thread">
              {(detail) => (
                <ChatThreadPane key={detail.summary.id} detail={detail} t={t} isDeveloper={isDeveloper} typingUser={typingUser} />
              )}
            </QueryView>
          </div>
        ) : (
          <GlassCard className="flex min-h-[480px] flex-col items-center justify-center gap-3 text-center">
            <Bot aria-hidden className="size-10 text-emerald-deep" />
            <p className="max-w-sm text-sm text-ink-soft">{t.selectConversationPrompt}</p>
          </GlassCard>
        )}

        {activeId && detailQuery.data && (
          <div className={cn('min-w-0', !routeId && 'hidden md:block')}>
            <ChatContextSidebar detail={detailQuery.data} t={t} isDeveloper={isDeveloper} />
          </div>
        )}
      </div>
    </div>
  );
}
