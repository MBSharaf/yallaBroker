import { useQuery } from '@tanstack/react-query';
import { auth, formatDate, LoginOutcome } from '@yallabroker/core';
import { accountCopy } from '@yallabroker/core/copy';
import { DataTable, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { QueryView } from '../session/QueryView';

const EMPTY_COPY = {
  en: 'No sign-in activity recorded yet.',
  ar: 'لا يوجد سجل دخول مسجل حتى الآن.',
} as const;

export function LoginActivityCard() {
  const { locale } = useLocale();
  const t = accountCopy[locale].security;
  const activity = useQuery({ queryKey: ['login-activity'], queryFn: auth.loginActivity });

  return (
    <GlassCard className="flex flex-col gap-5">
      <h2 className="text-lg font-semibold">{t.activity}</h2>
      <QueryView query={activity}>
        {(items) =>
          items.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{EMPTY_COPY[locale]}</p>
          ) : (
            <DataTable
              label={t.activity}
              rows={items}
              rowKey={(row) => String(row.id)}
              columns={[
                { key: 'when', header: t.when, cell: (row) => formatDate(row.occurredAtUtc, locale) },
                {
                  key: 'device',
                  header: t.device,
                  cell: (row) => t.platforms[row.clientPlatform] ?? row.clientPlatform,
                },
                {
                  key: 'address',
                  header: t.address,
                  cell: (row) => <bdi dir="ltr">{row.ipAddress}</bdi>,
                },
                {
                  key: 'result',
                  header: t.result,
                  cell: (row) =>
                    row.outcome === LoginOutcome.Success ? (
                      <StatusPill tone="success">{t.succeeded}</StatusPill>
                    ) : (
                      <StatusPill tone="danger">{t.blocked}</StatusPill>
                    ),
                },
              ]}
            />
          )
        }
      </QueryView>
    </GlassCard>
  );
}
