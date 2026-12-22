import { useQuery } from '@tanstack/react-query';
import { adminBoostPush, formatDay } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { cn, GlassButton, Notice, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { ADMIN_BOOST_QUOTA_KEY, adminBoostQuotaQuery } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';

const DAY = 86_400_000;

/** The paid pushes of the last week, and how many more may go out today. */
export function AdminLaunchBoostPanel() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale].adminBoost;
  const { can } = usePermissions();
  const quota = useQuery({ ...adminBoostQuotaQuery, enabled: can('platform.campaigns.view') });
  const updateLimit = useAction((limit: number) => adminBoostPush.updateAntiSpamLimit(limit), {
    done: t.updated,
    refresh: [ADMIN_BOOST_QUOTA_KEY],
  });
  if (!can('platform.campaigns.view')) return null;

  return (
    <section className="s-card s-deep">
      <QueryView query={quota}>
        {(data) => (
          <>
            <div className="s-hd">
              <h2 className="s-h2">{t.title}</h2>
              <span className="s-sub">{t.quotaSummary(data.usedToday, data.dailyLimit)}</span>
            </div>
            {updateLimit.error && <Notice tone="danger">{updateLimit.error}</Notice>}
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {Array.from({ length: 7 }, (_, index) => {
                const day = new Date(Date.now() - (6 - index) * DAY).toISOString();
                const sent = data.recentDispatches.filter((entry) => entry.dispatchedAtUtc.slice(0, 10) === day.slice(0, 10));
                return (
                  <li key={day} className={cn('rounded-panel px-3 py-2.5 text-sm', sent.length > 0 ? 's-on' : 'bg-white/45 dark:bg-white/5')}>
                    <b className="block font-semibold">{index === 6 ? t.today : formatDay(day, locale)}</b>
                    {sent.length > 0 ? t.reached(sent.reduce((sum, entry) => sum + entry.recipientCount, 0)) : t.nothing}
                  </li>
                );
              })}
            </ol>
            {can('platform.campaigns.antispam.manage') && (
              <form
                key={data.dailyLimit}
                className="mt-4 flex flex-wrap items-end gap-3"
                onSubmit={onFields<'limit'>(({ limit }) => updateLimit.run(Number(limit)))}
              >
                <TextField name="limit" label={t.dailyLimitLabel} type="number" min={1} max={10} dir="ltr" defaultValue={data.dailyLimit} required className="w-56 max-w-full" />
                <GlassButton type="submit" variant="glass" disabled={updateLimit.busy}>{t.updateLimit}</GlassButton>
              </form>
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
