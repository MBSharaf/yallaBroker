import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi, ConversationState, formatDate } from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import {
  BentoGrid,
  buttonClass,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import { Activity, AlertTriangle, Bot, CheckCircle2, Hand, Headset, MessageSquare, Settings, UserCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { CONVERSATION_STATE_TONE, conversationStateLabel } from './chatStyles';
import { developerChatDashboardQuery } from './queries';

export function DeveloperChatDashboardPage() {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const { can } = usePermissions();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dashboardQuery = useQuery(developerChatDashboardQuery);

  const takeoverMutation = useMutation({
    mutationFn: ({ id, rowVersion }: { id: string; rowVersion: string }) => chatApi.takeover(id, rowVersion),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      void navigate(`/portal/chat/${updated.id}`);
    },
  });

  return (
    <QueryView query={dashboardQuery}>
      {(data) => (
        <div className="flex flex-col gap-6">
          <EmeraldHeroCard className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={data.isAiAgentEnabled ? 'success' : 'gold'}>
                  <Bot aria-hidden className="size-3.5" />
                  {locale === 'ar' ? data.assistantDisplayNameAr : data.assistantDisplayNameEn}
                </StatusPill>
                {data.useBuiltInSandbox && <StatusPill className="bg-white/10 text-white">{t.agentSettings.sandboxBadge}</StatusPill>}
              </div>
              <h2 className="text-2xl font-extrabold">{t.dashboard.title}</h2>
              <p className="max-w-2xl text-sm text-mint-tint">{t.dashboard.subtitle}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/portal/chat" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                <MessageSquare aria-hidden className="size-4" />
                {t.dashboard.openInbox}
              </Link>
              {can('chat.agent_settings.manage') && (
                <Link to="/portal/chat/agent-settings" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Settings aria-hidden className="size-4" />
                  {t.dashboard.openSettings}
                </Link>
              )}
            </div>
          </EmeraldHeroCard>

          <BentoGrid className="grid-cols-2 lg:grid-cols-4">
            <KpiBox icon={Bot} label={t.dashboard.aiActiveKpi} value={data.kpis.aiActiveCount} />
            <KpiBox
              icon={Headset}
              label={t.dashboard.waitingHumanKpi}
              value={data.kpis.waitingForHumanCount}
              alert={data.kpis.waitingForHumanCount > 0}
            />
            <KpiBox icon={UserCheck} label={t.dashboard.humanActiveKpi} value={data.kpis.humanActiveCount} />
            <KpiBox icon={Activity} label={t.dashboard.new24hKpi} value={data.kpis.newLast24Hours} />
          </BentoGrid>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Attention Queue */}
            <GlassCard className="flex flex-col gap-3 lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold">{t.dashboard.attentionQueueTitle}</h3>
                <Link to="/portal/chat" className="text-xs font-semibold text-emerald-deep hover:underline">
                  {t.dashboard.openInbox}
                </Link>
              </div>
              {data.attentionQueue.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-soft">{t.dashboard.attentionQueueEmpty}</p>
              ) : (
                <div className="divide-y divide-hairline">
                  {data.attentionQueue.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/portal/chat/${item.id}`}
                            className="font-bold text-ink hover:text-emerald-deep hover:underline"
                          >
                            {item.brokerageName} · {item.brokerDisplayName}
                          </Link>
                          <StatusPill tone={CONVERSATION_STATE_TONE[item.state]}>
                            {conversationStateLabel(item.state, t)}
                          </StatusPill>
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">
                          <bdi>
                            {systemNoticeText(item.escalationReason ?? item.lastMessagePreview ?? item.contextProjectName ?? '', locale)}
                          </bdi>
                        </p>
                        <span className="text-[11px] text-ink-soft">{formatDate(item.lastMessageAtUtc, locale)}</span>
                      </div>

                      {item.state !== ConversationState.HumanActive && can('chat.takeover') ? (
                        <GlassButton
                          size="sm"
                          variant="primary"
                          disabled={takeoverMutation.isPending}
                          onClick={() => takeoverMutation.mutate({ id: item.id, rowVersion: item.rowVersion })}
                        >
                          <Hand aria-hidden className="size-4" />
                          {t.dashboard.takeoverNow}
                        </GlassButton>
                      ) : (
                        <Link
                          to={`/portal/chat/${item.id}`}
                          className={buttonClass({ variant: 'glass', size: 'sm' })}
                        >
                          {t.dashboard.openInbox}
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            {/* Webhook Health */}
            <GlassCard className="flex flex-col gap-4">
              <h3 className="text-base font-extrabold">{t.dashboard.webhookHealthTitle}</h3>
              <dl className="flex flex-col gap-3 text-sm">
                <div className="flex items-center justify-between rounded-xl border border-hairline p-3">
                  <dt className="flex items-center gap-2 text-ink-soft">
                    <CheckCircle2 aria-hidden className="size-4 text-emerald-deep" />
                    {t.dashboard.succeeded24h}
                  </dt>
                  <dd className="text-lg font-extrabold">{data.webhookSucceededLast24h}</dd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-hairline p-3">
                  <dt className="flex items-center gap-2 text-ink-soft">
                    <Activity aria-hidden className="size-4 text-amber-500" />
                    {t.dashboard.retrying}
                  </dt>
                  <dd className="text-lg font-extrabold">{data.webhookRetryingCount}</dd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-hairline p-3">
                  <dt className="flex items-center gap-2 text-ink-soft">
                    <AlertTriangle aria-hidden className="size-4 text-rose-500" />
                    {t.dashboard.deadLetter}
                  </dt>
                  <dd className="text-lg font-extrabold text-rose-600">{data.webhookDeadLetterCount}</dd>
                </div>
              </dl>
              {can('chat.agent_settings.manage') && (
                <Link
                  to="/portal/chat/agent-settings"
                  className={buttonClass({ variant: 'glass', size: 'sm' })}
                >
                  <Settings aria-hidden className="size-4" />
                  {t.dashboard.openSettings}
                </Link>
              )}
            </GlassCard>
          </div>
        </div>
      )}
    </QueryView>
  );
}

interface KpiBoxProps {
  icon: typeof Bot;
  label: string;
  value: number;
  alert?: boolean;
}

function KpiBox({ icon: Icon, label, value, alert }: KpiBoxProps) {
  return (
    <GlassCard className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-ink-soft">
        <span className="text-xs font-semibold">{label}</span>
        <Icon aria-hidden className={alert ? 'size-4 text-amber-500' : 'size-4 text-emerald-deep'} />
      </div>
      <p className="text-2xl font-extrabold">{value}</p>
    </GlassCard>
  );
}
