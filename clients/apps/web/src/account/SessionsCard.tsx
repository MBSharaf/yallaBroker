import { useQuery } from '@tanstack/react-query';
import { auth, formatAgo } from '@yallabroker/core';
import { accountCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { Monitor, Smartphone } from '@yallabroker/ui/icons';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';

const EMPTY_COPY = {
  en: 'No active sessions found.',
  ar: 'لا توجد جلسات نشطة حالياً.',
} as const;

export function SessionsCard() {
  const { locale } = useLocale();
  const t = accountCopy[locale].security;
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: auth.sessions });
  const revoke = useAction(auth.revokeSession, { done: t.ended, refresh: [['sessions']] });

  return (
    <GlassCard className="flex flex-col gap-5">
      <h2 className="text-lg font-semibold">{t.sessions}</h2>
      {revoke.error && <Notice tone="danger">{revoke.error}</Notice>}
      <QueryView query={sessions}>
        {(items) =>
          items.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-soft">{EMPTY_COPY[locale]}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-ink/10">
              {items.map((session) => {
                const Icon = session.clientPlatform === 'web' ? Monitor : Smartphone;
                return (
                  <li key={session.deviceId} className="flex flex-wrap items-center gap-3 py-3.5">
                    <Icon aria-hidden className="size-5 text-ink-soft" strokeWidth={1.75} />
                    <div className="me-auto text-sm">
                      <p className="font-semibold">
                        {t.platforms[session.clientPlatform] ?? session.deviceName}
                      </p>
                      <p className="text-ink-soft">{formatAgo(session.lastSeenAtUtc, locale)}</p>
                    </div>
                    {session.isCurrentSession ? (
                      <StatusPill tone="success">{t.current}</StatusPill>
                    ) : (
                      <GlassButton
                        variant="glass"
                        size="sm"
                        disabled={revoke.busy}
                        onClick={() => revoke.run(session.deviceId)}
                      >
                        {t.end}
                      </GlassButton>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
    </GlassCard>
  );
}
