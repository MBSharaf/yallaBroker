import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi, ConversationState, formatAgo } from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import { buttonClass, GlassButton, GlassCard, Kpis, Lines, useLocale, Who } from '@yallabroker/ui';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { developerKnowledgeQuery, developerReportQuery } from '../knowledge/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { developerChatDashboardQuery } from './queries';

const DAYS = 30;
const MAX_SOURCES = 5;

const copy = {
  en: {
    replies: 'Assistant replies in 30 days', chats: 'Chats in 30 days', alone: 'Finished without an employee',
    who: 'Who answered the brokers?', assistant: 'The assistant', employees: 'Your employees', brokers: 'Broker messages',
    learns: 'What does it learn from?', noSources: 'The assistant has no files yet. It answers from your units and prices only.', files: 'Manage the files',
    vip: 'The assistant mentions VIP units only to your VIP partners.', teach: 'Teach it the answer', rating: 'Rating from brokers', outOfFive: (stars: number) => `${stars.toFixed(1)} of 5`, now: 'Right now',
  },
  ar: {
    replies: 'رسالة رد عليها في 30 يوم', chats: 'محادثة في 30 يوم', alone: 'خلصت من غير موظف',
    who: 'مين رد على البروكرز؟', assistant: 'المساعد', employees: 'موظفينك', brokers: 'رسايل البروكرز',
    learns: 'بيتعلم من إيه؟', noSources: 'المساعد لسه معندوش ملفات. بيرد من وحداتك وأسعارك بس.', files: 'الملفات',
    vip: 'المساعد مابيقولش عن وحدات VIP إلا لشركاء VIP بتوعك.', teach: 'علّمه الإجابة', rating: 'تقييم البروكرز', outOfFive: (stars: number) => `${stars.toFixed(1)} من 5`, now: 'دلوقتي',
  },
};

export function DeveloperChatDashboardPage() {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const own = copy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const range = useMemo(() => {
    const to = new Date();
    return { fromUtc: new Date(to.getTime() - DAYS * 86_400_000).toISOString(), toUtc: to.toISOString() };
  }, []);
  const dashboard = useQuery(developerChatDashboardQuery);
  const chat = useQuery({ ...developerReportQuery(range), enabled: can('reports.view') }).data?.chat;
  const sources = useQuery({ ...developerKnowledgeQuery({ aiSourceOnly: true }), enabled: can('knowledge.view') }).data?.items;

  const takeover = useMutation({
    mutationFn: ({ id, rowVersion }: { id: string; rowVersion: string }) => chatApi.takeover(id, rowVersion),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      void navigate(`/portal/chat/${updated.id}`);
    },
  });

  const answered = chat ? chat.aiMessagesInPeriod + chat.humanDeveloperMessagesInPeriod : 0;
  const share = (count: number) => (answered > 0 ? (count / answered) * 100 : 0);

  return (
    <QueryView query={dashboard}>
      {(data) => (
        <div className="s-row">
          <div className="s-hd mb-0">
            <p className="s-sub">{t.dashboard.subtitle}</p>
            {can('chat.agent_settings.manage') && (
              <Link to="/portal/chat/agent-settings" className={buttonClass({ variant: 'glass' })}>{t.dashboard.openSettings}</Link>
            )}
          </div>
          <Kpis
            items={[
              ...(chat
                ? [
                    { label: own.replies, value: chat.aiMessagesInPeriod.toLocaleString('en-US') },
                    { label: own.chats, value: chat.conversationsInPeriod.toLocaleString('en-US') },
                    { label: own.alone, value: chat.conversationsInPeriod > 0 ? `${100 - chat.humanTakeoverRatePercent}%` : '—' },
                  ]
                : [{ label: t.dashboard.new24hKpi, value: data.kpis.newLast24Hours }]),
              data.averageRating === null
                ? { label: t.dashboard.waitingHumanKpi, value: data.kpis.waitingForHumanCount }
                : { label: own.rating, value: own.outOfFive(data.averageRating) },
            ]}
          />
          <div className="s-row s-g53">
            <GlassCard>
              <div className="s-hd">
                <h2 className="s-h2">{t.dashboard.attentionQueueTitle}</h2>
                <Link to="/portal/chat" className="s-link">{t.dashboard.openInbox}</Link>
              </div>
              {data.attentionQueue.length === 0 ? (
                <p className="s-sub py-8 text-center">{t.dashboard.attentionQueueEmpty}</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {data.attentionQueue.map((item) => (
                    <li key={item.id} className="grid gap-2.5 py-3">
                      <div className="s-hd mb-0">
                        <Who name={item.brokerDisplayName}><small className="s-sub block">{item.brokerageName}</small></Who>
                        <small className="s-sub">{formatAgo(item.lastMessageAtUtc, locale)}</small>
                      </div>
                      <p className="wrap-anywhere">
                        <bdi>{systemNoticeText(item.escalationReason ?? item.lastMessagePreview ?? item.contextProjectName ?? '', locale)}</bdi>
                      </p>
                      <div className="s-chips">
                        {item.state !== ConversationState.HumanActive && can('chat.takeover') ? (
                          <GlassButton size="sm" disabled={takeover.isPending} onClick={() => takeover.mutate({ id: item.id, rowVersion: item.rowVersion })}>
                            {t.dashboard.takeoverNow}
                          </GlassButton>
                        ) : (
                          <Link to={`/portal/chat/${item.id}`} className={buttonClass({ variant: 'glass', size: 'sm' })}>{t.dashboard.openInbox}</Link>
                        )}
                        {can('knowledge.create') && (
                          <Link to="/portal/knowledge?new=1" className={buttonClass({ variant: 'glass', size: 'sm' })}>{own.teach}</Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>
            <div className="s-stack">
              {chat && (
                <GlassCard>
                  <h2 className="s-h2 mb-3">{own.who}</h2>
                  <Lines
                    items={[
                      { label: own.assistant, value: chat.aiMessagesInPeriod, percent: share(chat.aiMessagesInPeriod) },
                      { label: own.employees, value: chat.humanDeveloperMessagesInPeriod, percent: share(chat.humanDeveloperMessagesInPeriod), color: 'var(--s-sold)' },
                      { label: own.brokers, value: chat.brokerMessagesInPeriod },
                    ]}
                  />
                </GlassCard>
              )}
              <GlassCard>
                <h2 className="s-h2 mb-3">{own.now}</h2>
                <Lines
                  ruled
                  items={[
                    { label: t.dashboard.aiActiveKpi, value: data.kpis.aiActiveCount },
                    { label: t.dashboard.humanActiveKpi, value: data.kpis.humanActiveCount },
                    { label: t.dashboard.new24hKpi, value: data.kpis.newLast24Hours },
                    ...(data.useBuiltInSandbox
                      ? []
                      : [
                          { label: t.dashboard.succeeded24h, value: data.webhookSucceededLast24h },
                          { label: t.dashboard.deadLetter, value: data.webhookDeadLetterCount },
                        ]),
                  ]}
                />
              </GlassCard>
              {sources && (
                <GlassCard className="flex flex-col gap-3">
                  <h2 className="s-h2">{own.learns}</h2>
                  {sources.length === 0 ? (
                    <p className="s-sub">{own.noSources}</p>
                  ) : (
                    <Lines ruled items={sources.slice(0, MAX_SOURCES).map((doc) => ({ label: doc.title, value: doc.updatedAtUtc ? formatAgo(doc.updatedAtUtc, locale) : "" }))} />
                  )}
                  <Link to="/portal/knowledge" className={buttonClass({ variant: 'glass' })}>{own.files}</Link>
                  <p className="s-note">{own.vip}</p>
                </GlassCard>
              )}
            </div>
          </div>
        </div>
      )}
    </QueryView>
  );
}
