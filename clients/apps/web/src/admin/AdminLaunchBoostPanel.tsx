import { useQuery } from '@tanstack/react-query';
import { adminBoostPush, formatDate } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Megaphone, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { ADMIN_BOOST_QUOTA_KEY, adminBoostQuotaQuery } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';

export function AdminLaunchBoostPanel() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale].adminBoost;
  const { can } = usePermissions();
  const [limitDraft, setLimitDraft] = useState('');

  const quota = useQuery({
    ...adminBoostQuotaQuery,
    enabled: can('platform.campaigns.view'),
  });

  const updateLimit = useAction(
    (nextLimit: number) => adminBoostPush.updateAntiSpamLimit(nextLimit),
    {
      done: t.updateLimit,
      refresh: [ADMIN_BOOST_QUOTA_KEY],
    },
  );

  if (!can('platform.campaigns.view')) return null;

  return (
    <GlassCard className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-extrabold">
            <Megaphone aria-hidden className="size-5 text-emerald-deep" />
            {t.title}
          </h3>
          <p className="mt-1 text-sm text-ink-soft">{t.subtitle}</p>
        </div>
      </div>

      {updateLimit.error && <Notice tone="danger">{updateLimit.error}</Notice>}

      <QueryView query={quota}>
        {(data) => (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusPill tone={data.remainingToday > 0 ? 'success' : 'gold'}>
                <ShieldAlert aria-hidden className="size-3.5" />
                {t.quotaSummary(data.usedToday, data.dailyLimit, data.remainingToday)}
              </StatusPill>
              {data.remainingToday === 0 && (
                <span className="text-xs font-semibold text-amber-700">{t.limitReachedNote}</span>
              )}
            </div>

            {can('platform.campaigns.antispam.manage') && (
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(limitDraft || data.dailyLimit);
                  if (parsed >= 1 && parsed <= 10) {
                    updateLimit.run(parsed);
                  }
                }}
              >
                <TextField
                  label={t.dailyLimitLabel}
                  type="number"
                  min={1}
                  max={10}
                  dir="ltr"
                  value={limitDraft === '' ? String(data.dailyLimit) : limitDraft}
                  onChange={(e) => setLimitDraft(e.target.value)}
                  className="w-64"
                />
                <GlassButton type="submit" size="sm" disabled={updateLimit.busy}>
                  {t.updateLimit}
                </GlassButton>
              </form>
            )}

            <div>
              <h4 className="mb-2 text-sm font-bold">{t.recentDispatches}</h4>
              {data.recentDispatches.length === 0 ? (
                <p className="text-xs text-ink-soft">{t.noDispatches}</p>
              ) : (
                <div className="divide-y divide-hairline text-xs">
                  {data.recentDispatches.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="font-mono text-ink-soft" dir="ltr">{entry.campaignId.slice(0, 8)}</span>
                      <span className="font-semibold">{entry.recipientCount} recipients</span>
                      <span className="text-ink-soft">{formatDate(entry.dispatchedAtUtc, locale)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </QueryView>
    </GlassCard>
  );
}
