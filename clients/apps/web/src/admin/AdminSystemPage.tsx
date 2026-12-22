import { useQuery } from '@tanstack/react-query';
import { formatDate, platformAdminApi, WebhookDeliveryStatus } from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import {
  GlassButton,
  GlassCard,
  Notice,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  Activity,
  Database,
  RefreshCw,
  ScrollText,
  Search,
  Server,
  Settings2,
  Webhook,
} from 'lucide-react';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import {
  ADMIN_ANALYTICS_KEY,
  ADMIN_AUDIT_LOGS_KEY,
  ADMIN_SETTINGS_KEY,
  ADMIN_SYSTEM_HEALTH_KEY,
  ADMIN_WEBHOOKS_DLQ_KEY,
  adminSettingsQuery,
  adminSystemHealthQuery,
} from './platformAdminQueries';

const WEBHOOK_STATUS_LABELS: Record<number, { en: string; ar: string }> = {
  [WebhookDeliveryStatus.Pending]: { en: 'Pending', ar: 'قيد الانتظار' },
  [WebhookDeliveryStatus.Succeeded]: { en: 'Succeeded', ar: 'ناجح' },
  [WebhookDeliveryStatus.Retrying]: { en: 'Retrying', ar: 'إعادة محاولة' },
  [WebhookDeliveryStatus.FailedPermanent]: { en: 'Failed Permanent', ar: 'فشل نهائي' },
  [WebhookDeliveryStatus.DeadLetter]: { en: 'Dead Letter (DLQ)', ar: 'قائمة DLQ' },
};

export function AdminSystemPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = platformAdminCopy[locale].system;
  const { can } = usePermissions();

  const [auditSearch, setAuditSearch] = useState('');
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});

  const healthQuery = useQuery({
    ...adminSystemHealthQuery,
    enabled: can('platform.jobs.view'),
  });

  const dlqQuery = useQuery({
    queryKey: ADMIN_WEBHOOKS_DLQ_KEY,
    queryFn: () => platformAdminApi.webhooksDlq({ pageSize: 25 }),
    enabled: can('platform.webhooks_dlq.manage'),
  });

  const auditQuery = useQuery({
    queryKey: [...ADMIN_AUDIT_LOGS_KEY, auditSearch],
    queryFn: () =>
      platformAdminApi.auditLogs({ search: auditSearch || undefined, pageSize: 30 }),
    enabled: can('platform.audit.view'),
  });

  const settingsQuery = useQuery({
    ...adminSettingsQuery,
    enabled: can('platform.settings.manage'),
  });

  const replayAction = useAction((id: string) => platformAdminApi.replayWebhook(id), {
    done: t.replayedMsg,
    refresh: [ADMIN_WEBHOOKS_DLQ_KEY, ADMIN_SYSTEM_HEALTH_KEY, ADMIN_ANALYTICS_KEY, ADMIN_AUDIT_LOGS_KEY],
  });

  const saveSettingAction = useAction(
    ({ key, value }: { key: string; value: string }) => platformAdminApi.updateSetting(key, value),
    {
      done: t.settingSaved,
      refresh: [ADMIN_SETTINGS_KEY, ADMIN_AUDIT_LOGS_KEY],
    },
  );

  return (
    <div className="flex flex-col gap-6">
      {(replayAction.error || saveSettingAction.error) && (
        <Notice tone="danger">{replayAction.error || saveSettingAction.error}</Notice>
      )}

      {/* 1. Infrastructure & Background Jobs Health */}
      {can('platform.jobs.view') && (
        <GlassCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <Server aria-hidden className="size-4 text-emerald-deep" />
              {t.healthTitle}
            </h2>
            <GlassButton size="sm" variant="glass" onClick={() => void healthQuery.refetch()}>
              <RefreshCw aria-hidden className="size-3.5" />
              {ar ? 'تحديث' : 'Refresh'}
            </GlassButton>
          </div>
          <QueryView query={healthQuery}>
            {(h) => (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-hairline bg-surface-muted/60 p-4">
                    <p className="text-xs font-semibold text-ink-muted">{t.health.status}</p>
                    <div className="mt-1.5">
                      <StatusPill
                        tone={
                          h.overallStatus === 'Healthy'
                            ? 'success'
                            : h.overallStatus === 'Degraded'
                              ? 'gold'
                              : 'danger'
                        }
                      >
                        <Activity aria-hidden className="size-3.5" />
                        {h.overallStatus === 'Healthy'
                          ? t.statusHealthy
                          : h.overallStatus === 'Degraded'
                            ? t.statusDegraded
                            : t.statusUnhealthy}
                      </StatusPill>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-hairline bg-surface-muted/60 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                      <Database aria-hidden className="size-3.5" />
                      {t.health.database}
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-ink">{h.databaseProvider}</p>
                    <p className="text-[11px] text-ink-soft">{t.health.storage(h.storageProvider)}</p>
                  </div>
                  <div className="rounded-2xl border border-hairline bg-surface-muted/60 p-4">
                    <p className="text-xs font-semibold text-ink-muted">{t.health.outbox}</p>
                    <p className="mt-1 text-sm font-extrabold text-ink tabular-nums">
                      {t.health.processed(h.processedOutboxLast24h)}
                    </p>
                    <p className="text-[11px] text-ink-soft tabular-nums">
                      {t.health.waiting(h.pendingOutboxMessages, h.failedOutboxMessages + h.deadLetterOutboxMessages)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-hairline bg-surface-muted/60 p-4">
                    <p className="text-xs font-semibold text-ink-muted">{t.health.webhooks}</p>
                    <p className="mt-1 text-sm font-extrabold text-ink tabular-nums">
                      {t.health.webhookFailures(h.failedWebhooksDlqCount, h.retryingWebhooksCount)}
                    </p>
                    <p className="text-[11px] text-ink-soft tabular-nums">
                      {t.health.deliveries(h.totalWebhookDeliveries)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {h.recurringJobs.map((job) => (
                    <div
                      key={job.id}
                      className="flex items-center justify-between rounded-2xl border border-hairline bg-surface p-3 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-ink" dir="ltr">
                          {job.id}
                        </p>
                        <p className="font-mono text-[11px] text-ink-muted" dir="ltr">
                          CRON: {job.cron}
                        </p>
                      </div>
                      <StatusPill tone="success">{job.lastState}</StatusPill>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </QueryView>
        </GlassCard>
      )}

      {/* 2. Failed Webhooks / DLQ Queue with 1-Click Replay */}
      {can('platform.webhooks_dlq.manage') && (
        <GlassCard>
          <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-ink">
            <Webhook aria-hidden className="size-4 text-emerald-deep" />
            {t.dlqTitle}
          </h2>
          <QueryView query={dlqQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="text-sm text-ink-soft">{t.noDlq}</p>
              ) : (
                <div className="divide-y divide-hairline">
                  {page.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-ink">{item.developerName}</span>
                          <span className="font-mono text-xs text-emerald-deep" dir="ltr">
                            {item.eventType}
                          </span>
                          <StatusPill tone={item.status === WebhookDeliveryStatus.DeadLetter ? 'danger' : 'gold'}>
                            {WEBHOOK_STATUS_LABELS[item.status]?.[locale] ?? item.status}
                          </StatusPill>
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-ink-muted" dir="ltr">
                          {item.targetUrl} · corr: {item.correlationId} · attempts: {item.attemptCount}/{item.maxAttempts}
                          {item.replayedCount > 0 ? ` · replayed ×${item.replayedCount}` : ''}
                        </p>
                        {item.lastError && (
                          <p className="mt-1 text-xs font-medium text-danger">{item.lastError}</p>
                        )}
                      </div>
                      <GlassButton
                        size="sm"
                        disabled={replayAction.busy}
                        onClick={() => replayAction.run(item.id)}
                      >
                        <RefreshCw aria-hidden className="size-3.5" />
                        {t.replayBtn}
                      </GlassButton>
                    </div>
                  ))}
                </div>
              )
            }
          </QueryView>
        </GlassCard>
      )}

      {/* 3. Global Platform Settings */}
      {can('platform.settings.manage') && (
        <GlassCard>
          <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-ink">
            <Settings2 aria-hidden className="size-4 text-emerald-deep" />
            {t.settingsTitle}
          </h2>
          <QueryView query={settingsQuery}>
            {(items) => (
              <div className="divide-y divide-hairline">
                {items.map((s) => {
                  const draft = settingDrafts[s.key] ?? s.value;
                  return (
                    <div
                      key={s.key}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-bold text-ink" dir="ltr">
                          {s.key}
                        </p>
                        <p className="text-xs text-ink-soft">{s.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={s.key}
                          value={draft}
                          onChange={(e) =>
                            setSettingDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))
                          }
                          dir="ltr"
                          className="w-36 rounded-full border border-hairline bg-surface px-3 py-1.5 font-mono text-xs font-bold text-ink"
                        />
                        <GlassButton
                          size="sm"
                          disabled={saveSettingAction.busy || draft === s.value}
                          onClick={() => saveSettingAction.run({ key: s.key, value: draft })}
                        >
                          {t.saveSetting}
                        </GlassButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </QueryView>
        </GlassCard>
      )}

      {/* 4. Immutable Admin Audit Trail (Read-Only) */}
      {can('platform.audit.view') && (
        <GlassCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <ScrollText aria-hidden className="size-4 text-emerald-deep" />
              {t.auditTitle}
            </h2>
            <div className="relative w-full max-w-xs">
              <Search
                aria-hidden
                className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={t.searchAudits}
                aria-label={t.searchAudits}
                className="w-full rounded-full border border-hairline bg-surface py-1.5 pe-3 ps-9 text-xs text-ink placeholder:text-ink-muted focus:border-emerald-deep focus:outline-none"
              />
            </div>
          </div>

          <QueryView query={auditQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="text-sm text-ink-soft">{t.noAudits}</p>
              ) : (
                <div role="region" aria-label={t.auditTitle} tabIndex={0} className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead>
                      <tr className="border-b border-hairline text-ink-muted">
                        <th className="py-2 text-start font-bold">{t.auditColumns.time}</th>
                        <th className="py-2 text-start font-bold">{t.auditColumns.action}</th>
                        <th className="py-2 text-start font-bold">{t.auditColumns.entity}</th>
                        <th className="py-2 text-start font-bold">{t.auditColumns.correlation}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {page.items.map((row) => (
                        <tr key={row.id}>
                          <td className="whitespace-nowrap py-2.5 text-ink-soft tabular-nums">
                            {formatDate(row.timestampUtc, locale)}
                          </td>
                          <td className="py-2.5 font-mono font-bold text-ink" dir="ltr">
                            {row.action}
                          </td>
                          <td className="py-2.5 font-mono text-ink-soft" dir="ltr">
                            {row.entityType} · {row.entityId.slice(0, 14)}
                          </td>
                          <td className="py-2.5 font-mono text-[11px] text-ink-muted" dir="ltr">
                            {row.correlationId.slice(0, 14)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </QueryView>
        </GlassCard>
      )}
    </div>
  );
}
