import { useMutation, useQuery, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import {
  chatApi,
  errorMessage,
  formatDate,
  WebhookDeliveryStatus,
  type AiAgentConfig,
  type RotateAiAgentCredentialsResponse,
} from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Check, Copy, KeyRound, RefreshCw, RotateCcw, Save, ShieldAlert } from '@yallabroker/ui/icons';
import { useState, type FormEvent } from 'react';
import { QueryView } from '../session/QueryView';
import { WEBHOOK_DELIVERY_TONE } from './chatStyles';
import { aiAgentConfigQuery, webhookDeliveriesQuery } from './queries';

export function AiAgentSettingsPage() {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const configQuery = useQuery(aiAgentConfigQuery);
  const deliveriesQuery = useQuery(webhookDeliveriesQuery());
  const queryClient = useQueryClient();
  // Held here: a new key changes the row version, which remounts the form, and the key is shown only once.
  const rotateMutation = useMutation({
    mutationFn: () => chatApi.rotateAgentCredentials(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['chat', 'agent-config'] }),
  });

  return (
    <div className="flex flex-col gap-6">
      <QueryView query={configQuery}>
        {(config) => (
          <>
            <AgentSettingsForm key={config.rowVersion} config={config} rotateMutation={rotateMutation} />
            {!config.useBuiltInSandbox && (
              <GlassCard className="flex flex-col gap-4">
                <h3 className="s-h2">{t.agentSettings.deliveriesTitle}</h3>
                <QueryView query={deliveriesQuery}>{(page) => <WebhookDeliveryList items={page.items} />}</QueryView>
              </GlassCard>
            )}
          </>
        )}
      </QueryView>
    </div>
  );
}

interface AgentSettingsFormProps {
  config: AiAgentConfig;
  rotateMutation: UseMutationResult<RotateAiAgentCredentialsResponse, Error, void>;
}

function AgentSettingsForm({ config, rotateMutation }: AgentSettingsFormProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const queryClient = useQueryClient();

  const [displayNameEn, setDisplayNameEn] = useState(config.assistantDisplayNameEn);
  const [displayNameAr, setDisplayNameAr] = useState(config.assistantDisplayNameAr);
  const [isEnabled, setIsEnabled] = useState(config.isEnabled);
  const [useBuiltInSandbox, setUseBuiltInSandbox] = useState(config.useBuiltInSandbox);
  const [outboundWebhookUrl, setOutboundWebhookUrl] = useState(config.outboundWebhookUrl ?? '');
  const [timeoutSeconds, setTimeoutSeconds] = useState(config.timeoutSeconds);
  const [maxRetryAttempts, setMaxRetryAttempts] = useState(config.maxRetryAttempts);
  const [escalationKeywordsCsv, setEscalationKeywordsCsv] = useState(config.escalationKeywordsCsv);
  const rotated = rotateMutation.data;
  const [copiedSecret, setCopiedSecret] = useState(false);

  const saveMutation = useMutation({
    mutationFn: () =>
      chatApi.updateAgentConfig({
        assistantDisplayNameEn: displayNameEn.trim(),
        assistantDisplayNameAr: displayNameAr.trim(),
        isEnabled,
        useBuiltInSandbox,
        outboundWebhookUrl: outboundWebhookUrl.trim() || null,
        timeoutSeconds,
        maxRetryAttempts,
        escalationKeywordsCsv: escalationKeywordsCsv.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'agent-config'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  const handleCopySecret = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSecret(true);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  return (
    <div className="s-row s-g53">
      <GlassCard className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">{t.agentSettings.title}</h2>
          <p className="mt-1 text-xs text-ink-soft">{t.agentSettings.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ai-name-en" className="mb-1 block text-xs font-semibold">
                {t.agentSettings.displayNameEn}
              </label>
              <input
                id="ai-name-en"
                type="text"
                required
                value={displayNameEn}
                onChange={(e) => setDisplayNameEn(e.target.value)}
                className="h-10 w-full rounded-panel border border-hairline bg-surface px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ai-name-ar" className="mb-1 block text-xs font-semibold">
                {t.agentSettings.displayNameAr}
              </label>
              <input
                id="ai-name-ar"
                type="text"
                required
                value={displayNameAr}
                onChange={(e) => setDisplayNameAr(e.target.value)}
                className="h-10 w-full rounded-panel border border-hairline bg-surface px-3 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) => setIsEnabled(e.target.checked)}
              className="size-4 accent-emerald-deep"
            />
            {t.agentSettings.enabledLabel}
          </label>

          <div className="rounded-panel border border-hairline bg-surface-muted p-3.5">
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={useBuiltInSandbox}
                onChange={(e) => setUseBuiltInSandbox(e.target.checked)}
                className="size-4 accent-emerald-deep"
              />
              {t.agentSettings.sandboxLabel}
            </label>
            <p className="mt-1.5 text-xs text-ink-soft">{t.agentSettings.sandboxHint}</p>
          </div>

          {!useBuiltInSandbox && (
            <div>
              <label htmlFor="ai-webhook-url" className="mb-1 block text-xs font-semibold">
                {t.agentSettings.webhookUrlLabel}
              </label>
              <input
                id="ai-webhook-url"
                type="url"
                value={outboundWebhookUrl}
                onChange={(e) => setOutboundWebhookUrl(e.target.value)}
                placeholder="https://"
                className="h-10 w-full rounded-panel border border-hairline bg-surface px-3 text-sm"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ai-timeout" className="mb-1 block text-xs font-semibold">
                {t.agentSettings.timeoutLabel}
              </label>
              <input
                id="ai-timeout"
                type="number"
                min={3}
                max={45}
                value={timeoutSeconds}
                onChange={(e) => setTimeoutSeconds(Number(e.target.value))}
                className="h-10 w-full rounded-panel border border-hairline bg-surface px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ai-retries" className="mb-1 block text-xs font-semibold">
                {t.agentSettings.maxRetriesLabel}
              </label>
              <input
                id="ai-retries"
                type="number"
                min={1}
                max={8}
                value={maxRetryAttempts}
                onChange={(e) => setMaxRetryAttempts(Number(e.target.value))}
                className="h-10 w-full rounded-panel border border-hairline bg-surface px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ai-keywords" className="mb-1 block text-xs font-semibold">
              {t.agentSettings.escalationKeywordsLabel}
            </label>
            <input
              id="ai-keywords"
              type="text"
              value={escalationKeywordsCsv}
              onChange={(e) => setEscalationKeywordsCsv(e.target.value)}
              className="h-10 w-full rounded-panel border border-hairline bg-surface px-3 text-sm"
            />
          </div>

          {saveMutation.error && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {errorMessage(saveMutation.error, locale)}
            </p>
          )}
          {saveMutation.isSuccess && (
            <p className="text-xs font-semibold text-emerald-deep">{t.agentSettings.savedToast}</p>
          )}

          <div>
            <GlassButton type="submit" variant="primary" size="sm" disabled={saveMutation.isPending}>
              <Save aria-hidden className="size-4" />
              {t.agentSettings.saveButton}
            </GlassButton>
          </div>
        </form>
      </GlassCard>

      <GlassCard className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <KeyRound aria-hidden className="size-4 text-emerald-deep" />
          <h3 className="text-sm font-semibold">{t.agentSettings.credentialsTitle}</h3>
        </div>

        <div className="rounded-panel border border-hairline bg-surface-muted p-3 text-xs">
          <span className="text-ink-soft">{t.agentSettings.agentKeyLabel}</span>
          <p className="mt-1 break-all tabular-nums font-semibold text-ink">{rotated?.agentKeyId ?? config.agentKeyId}</p>
        </div>

        <GlassButton
          type="button"
          variant="glass"
          size="sm"
          disabled={rotateMutation.isPending}
          onClick={() => {
            setCopiedSecret(false);
            rotateMutation.mutate();
          }}
        >
          <RefreshCw aria-hidden className="size-4" />
          {t.agentSettings.rotateButton}
        </GlassButton>

        {rotated && (
          <div className="rounded-panel bg-[#f3fbcf] p-3 text-xs dark:bg-[#e2f378]/12">
            <div className="flex items-start gap-1.5 font-semibold">
              <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>{t.agentSettings.secretOnceWarning}</span>
            </div>
            <p className="mt-2 break-all rounded-panel bg-surface p-2 tabular-nums text-xs font-semibold">
              {rotated.webhookHmacSecretOnce}
            </p>
            <GlassButton
              type="button"
              size="sm"
              variant="ghost"
              className="mt-2"
              onClick={() => void handleCopySecret(rotated.webhookHmacSecretOnce)}
            >
              {copiedSecret ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
              {locale === 'ar' ? (copiedSecret ? 'اتنسخ' : 'انسخ المفتاح') : copiedSecret ? 'Copied' : 'Copy the key'}
            </GlassButton>
          </div>
        )}
      </GlassCard>
    </div>
  );
}

function WebhookDeliveryList({
  items,
}: {
  items: Awaited<ReturnType<typeof chatApi.listWebhookDeliveries>>['items'];
}) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const queryClient = useQueryClient();

  const replayMutation = useMutation({
    mutationFn: (id: string) => chatApi.replayWebhookDelivery(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'webhook-deliveries'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
    },
  });

  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-soft">{t.agentSettings.deliveriesEmpty}</p>;
  }

  return (
    <div role="region" aria-label={t.agentSettings.deliveriesTitle} tabIndex={0} className="overflow-x-auto">
      <table className="w-full text-start text-xs">
        <thead className="border-b border-hairline text-ink-soft">
          <tr>
            <th className="pb-2 text-start font-semibold">{t.agentSettings.deliveryColumns.event}</th>
            <th className="pb-2 text-start font-semibold">{t.agentSettings.deliveryColumns.status}</th>
            <th className="pb-2 text-start font-semibold">{t.agentSettings.deliveryColumns.response}</th>
            <th className="pb-2 text-start font-semibold">{t.agentSettings.deliveryColumns.attempts}</th>
            <th className="pb-2 text-start font-semibold">{t.agentSettings.deliveryColumns.time}</th>
            <th className="pb-2 text-end font-semibold">{t.agentSettings.deliveryColumns.action}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {items.map((d) => (
            <tr key={d.id}>
              <td className="py-2.5 tabular-nums font-semibold">{d.eventType}</td>
              <td className="py-2.5">
                <StatusPill tone={WEBHOOK_DELIVERY_TONE[d.status]}>
                  {d.status === WebhookDeliveryStatus.Succeeded
                    ? t.agentSettings.deliveryStatuses.succeeded
                    : d.status === WebhookDeliveryStatus.DeadLetter
                      ? t.agentSettings.deliveryStatuses.deadLetter
                      : d.status === WebhookDeliveryStatus.Retrying
                        ? t.agentSettings.deliveryStatuses.retrying
                        : d.status === WebhookDeliveryStatus.FailedPermanent
                          ? t.agentSettings.deliveryStatuses.failed
                          : t.agentSettings.deliveryStatuses.pending}
                </StatusPill>
              </td>
              <td className="py-2.5 text-ink-soft">
                {d.lastHttpStatusCode ?? '—'} · {d.lastLatencyMs ?? 0}ms
                {d.lastError && (
                  <p dir="auto" className="mt-1 max-w-md break-all">
                    {d.lastError}
                  </p>
                )}
              </td>
              <td className="py-2.5">
                {d.attemptCount}/{d.maxAttempts}
              </td>
              <td className="py-2.5 text-ink-soft">{formatDate(d.createdAtUtc, locale)}</td>
              <td className="py-2.5 text-end">
                {d.status !== WebhookDeliveryStatus.Succeeded && (
                  <GlassButton
                    size="sm"
                    variant="glass"
                    disabled={replayMutation.isPending}
                    onClick={() => replayMutation.mutate(d.id)}
                  >
                    <RotateCcw aria-hidden className="size-3.5" />
                    {t.agentSettings.replayButton}
                  </GlassButton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
