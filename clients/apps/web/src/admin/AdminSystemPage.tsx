import { useQuery } from '@tanstack/react-query';
import { formatDate, platformAdminApi, WebhookDeliveryStatus } from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import { DataTable, GlassButton, GlassCard, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { RefreshCw } from '@yallabroker/ui/icons';
import { useState, type ReactNode } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { adminHomeCopy } from './copy';
import {
  ADMIN_ANALYTICS_KEY,
  ADMIN_AUDIT_LOGS_KEY,
  ADMIN_SETTINGS_KEY,
  ADMIN_SYSTEM_HEALTH_KEY,
  ADMIN_WEBHOOKS_DLQ_KEY,
  adminSettingsQuery,
  adminStaffQuery,
  adminSystemHealthQuery,
} from './platformAdminQueries';
import { actionText, partText, settingText } from './systemText';

export function AdminSystemPage() {
  const { can } = usePermissions();
  return (
    <div className="s-row">
      {can('platform.jobs.view') && <Health />}
      {can('platform.webhooks_dlq.manage') && <FailedMessages />}
      {can('platform.settings.manage') && <Settings />}
      {can('platform.audit.view') && <Log />}
    </div>
  );
}

function Health() {
  const { locale } = useLocale();
  const t = platformAdminCopy[locale].system;
  const own = adminHomeCopy[locale];
  const health = useQuery(adminSystemHealthQuery);
  const tile = (fine: boolean, name: string, value: ReactNode) => (
    <GlassCard key={name}>
      <StatusPill tone={fine ? 'success' : 'lime'}>{fine ? own.good : own.look}</StatusPill>
      <h2 className="mt-3 font-medium">{name}</h2>
      <p className="s-sub">{value}</p>
    </GlassCard>
  );
  return (
    <QueryView query={health}>
      {(h) => {
        const unsent = h.failedOutboxMessages + h.deadLetterOutboxMessages;
        const status = h.overallStatus === 'Healthy' ? t.statusHealthy : h.overallStatus === 'Degraded' ? t.statusDegraded : t.statusUnhealthy;
        return (
          <section aria-label={t.healthTitle}>
            <div className="s-row s-g4">
              {tile(h.overallStatus === 'Healthy', own.site, status)}
              {tile(h.databaseHealthy, own.data, h.databaseHealthy ? t.statusHealthy : t.statusUnhealthy)}
              {tile(unsent === 0, t.health.outbox, `${t.health.processed(h.processedOutboxLast24h)} · ${t.health.waiting(h.pendingOutboxMessages, unsent)}`)}
              {tile(h.failedWebhooksDlqCount === 0, t.health.webhooks, t.health.webhookFailures(h.failedWebhooksDlqCount, h.retryingWebhooksCount))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 px-1.5">
              <p className="s-sub">{own.jobs}: {h.recurringJobs.length} {own.job1}</p>
              <GlassButton size="sm" variant="glass" onClick={() => void health.refetch()}>
                <RefreshCw aria-hidden className="size-4" />
                {own.refresh}
              </GlassButton>
            </div>
          </section>
        );
      }}
    </QueryView>
  );
}

function FailedMessages() {
  const { locale } = useLocale();
  const t = platformAdminCopy[locale].system;
  const own = adminHomeCopy[locale];
  const failed = useQuery({ queryKey: ADMIN_WEBHOOKS_DLQ_KEY, queryFn: () => platformAdminApi.webhooksDlq({ pageSize: 25 }) });
  const replay = useAction((id: string) => platformAdminApi.replayWebhook(id), {
    done: t.replayedMsg,
    refresh: [ADMIN_WEBHOOKS_DLQ_KEY, ADMIN_SYSTEM_HEALTH_KEY, ADMIN_ANALYTICS_KEY, ADMIN_AUDIT_LOGS_KEY],
  });
  return (
    <GlassCard>
      <h2 className="s-h2 mb-2">{t.dlqTitle}</h2>
      {replay.error && <Notice tone="danger">{replay.error}</Notice>}
      <QueryView query={failed}>
        {(page) =>
          page.items.length === 0 ? (
            <p className="s-sub">{t.noDlq}</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {page.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium"><bdi>{item.developerName}</bdi></p>
                    <p className="s-sub">{own.tries(item.attemptCount, item.maxAttempts)} · {formatDate(item.createdAtUtc, locale)}</p>
                    {item.lastError && <p className="mt-1 text-sm text-danger wrap-anywhere"><bdi dir="ltr">{item.lastError}</bdi></p>}
                  </div>
                  <StatusPill tone={item.status === WebhookDeliveryStatus.Retrying ? 'lime' : 'danger'}>
                    {item.status === WebhookDeliveryStatus.Retrying ? own.trying : own.notSent}
                  </StatusPill>
                  <GlassButton size="sm" disabled={replay.busy} aria-label={`${t.replayBtn}: ${item.developerName}`} onClick={() => replay.run(item.id)}>{t.replayBtn}</GlassButton>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </GlassCard>
  );
}

function Settings() {
  const { locale } = useLocale();
  const t = platformAdminCopy[locale].system;
  const settings = useQuery(adminSettingsQuery);
  const save = useAction(({ key, value }: { key: string; value: string }) => platformAdminApi.updateSetting(key, value), {
    done: t.settingSaved,
    refresh: [ADMIN_SETTINGS_KEY, ADMIN_AUDIT_LOGS_KEY],
  });
  return (
    <GlassCard>
      <h2 className="s-h2 mb-3">{t.settingsTitle}</h2>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <QueryView query={settings}>
        {(items) => (
          <div className="s-row s-g2">
            {items.map((setting) => (
              <form key={`${setting.key}-${setting.value}`} className="flex items-end gap-3" onSubmit={onFields<'value'>(({ value }) => save.run({ key: setting.key, value }))}>
                <TextField name="value" label={settingText(setting.key, setting.description, locale)} defaultValue={setting.value} dir="ltr" required className="min-w-0 flex-1" />
                <GlassButton type="submit" variant="glass" disabled={save.busy}>{t.saveSetting}</GlassButton>
              </form>
            ))}
          </div>
        )}
      </QueryView>
    </GlassCard>
  );
}

function Log() {
  const { locale } = useLocale();
  const t = platformAdminCopy[locale].system;
  const own = adminHomeCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const log = useQuery({ queryKey: [...ADMIN_AUDIT_LOGS_KEY, search], queryFn: () => platformAdminApi.auditLogs({ search: search || undefined, pageSize: 30 }) });
  const team = useQuery({ ...adminStaffQuery, enabled: can('platform.users.view') }).data?.items ?? [];
  const nameOf = (userId: string | null) => (userId === null ? own.system : (team.find((member) => member.id === userId)?.fullName ?? '—'));
  return (
    <GlassCard>
      <h2 className="s-h2 mb-3">{t.auditTitle}</h2>
      <TextField label={t.searchAudits} type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="mb-3 max-w-md" />
      <QueryView query={log}>
        {(page) =>
          page.items.length === 0 ? (
            <p className="s-sub py-6">{t.noAudits}</p>
          ) : (
            <DataTable
              label={t.auditTitle}
              rows={page.items}
              rowKey={(row) => String(row.id)}
              columns={[
                { key: 'what', header: own.what, cell: (row) => <span className="font-medium">{actionText(row.action, locale)}</span> },
                { key: 'who', header: own.who, cell: (row) => <bdi>{nameOf(row.userId)}</bdi> },
                { key: 'when', header: own.when, cell: (row) => formatDate(row.timestampUtc, locale) },
                { key: 'part', header: own.part, cell: (row) => <StatusPill>{partText(row.action, locale)}</StatusPill> },
                { key: 'trace', header: t.auditColumns.correlation, cell: (row) => <bdi dir="ltr" className="s-sub">{row.correlationId.slice(0, 14)}</bdi> },
              ]}
            />
          )
        }
      </QueryView>
      <p className="s-note mt-4">{own.logNote}</p>
    </GlassCard>
  );
}
