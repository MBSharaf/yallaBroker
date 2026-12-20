import { useQuery } from '@tanstack/react-query';
import { auth, formatAgo, formatDate, LoginOutcome } from '@yallabroker/core';
import {
  DataTable,
  GlassButton,
  GlassCard,
  Notice,
  StatusPill,
  TextField,
  useLocale,
} from '@yallabroker/ui';
import { Monitor, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { useSignOut, useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { CodeField } from './CodeField';
import { accountCopy } from '@yallabroker/core/copy';
import { onFields } from './onFields';

export function SecurityPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale].security;
  const user = useUser();
  const resend = useAction(auth.resendVerification, { done: t.resent });

  return (
    <div className="flex flex-col gap-6">
      {!user.emailConfirmed && (
        <Notice
          tone="gold"
          action={
            <GlassButton
              variant="glass"
              size="sm"
              disabled={resend.busy}
              onClick={() => resend.run()}
            >
              {t.resend}
            </GlassButton>
          }
        >
          {resend.error ?? t.unconfirmed}
        </Notice>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <MfaCard />
        <SessionsCard />
      </div>
      <ActivityCard />
    </div>
  );
}

function MfaCard() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const { mfaEnabled } = useUser();
  const signOut = useSignOut();
  const [stopping, setStopping] = useState(false);
  const [setup, setSetup] = useState<{ manualEntryKey: string; provisioningUri: string }>();

  const start = useAction(auth.beginMfaSetup, { onDone: setSetup });
  // The API ends every session when this changes, so signing in again is the next step.
  const enable = useAction(auth.enableMfa, { onDone: () => void signOut() });
  const disable = useAction(
    (input: { password: string; code: string }) => auth.disableMfa(input.password, input.code),
    { onDone: () => void signOut() },
  );
  const error = start.error ?? enable.error ?? disable.error;

  return (
    <GlassCard className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t.security.mfa}</h2>
        <StatusPill tone={mfaEnabled ? 'success' : 'neutral'}>
          {mfaEnabled ? t.security.mfaOn : t.security.mfaOff}
        </StatusPill>
      </div>
      <p className="text-sm text-ink-soft">{t.security.mfaText}</p>
      {error && <Notice tone="danger">{error}</Notice>}

      {!mfaEnabled && !setup && (
        <GlassButton className="self-start" disabled={start.busy} onClick={() => start.run()}>
          {t.security.mfaStart}
        </GlassButton>
      )}
      {setup && (
        <form
          className="flex flex-col gap-5"
          onSubmit={onFields<'code'>(({ code }) => enable.run(code))}
        >
          <p className="text-sm font-semibold">{t.security.mfaScan}</p>
          <div className="flex flex-wrap items-center gap-5">
            <span className="rounded-panel bg-white p-3">
              <QRCodeSVG value={setup.provisioningUri} size={148} fgColor="#0F172A" />
            </span>
            <div className="min-w-0 text-sm">
              <p className="text-ink-soft">{t.security.mfaManual}</p>
              <bdi dir="ltr" className="font-mono font-semibold break-all">
                {setup.manualEntryKey}
              </bdi>
            </div>
          </div>
          <CodeField label={t.code} />
          <p className="text-sm text-ink-soft">{t.security.mfaRestart}</p>
          <GlassButton type="submit" className="self-start" disabled={enable.busy}>
            {t.verify}
          </GlassButton>
        </form>
      )}
      {mfaEnabled && !stopping && (
        <GlassButton variant="glass" className="self-start" onClick={() => setStopping(true)}>
          {t.security.mfaStop}
        </GlassButton>
      )}
      {mfaEnabled && stopping && (
        <form
          className="flex flex-col gap-5"
          onSubmit={onFields<'password' | 'code'>(disable.run)}
        >
          <p className="text-sm">{t.security.mfaStopText}</p>
          <TextField
            name="password"
            type="password"
            dir="ltr"
            label={t.password}
            autoComplete="current-password"
            required
          />
          <CodeField label={t.code} />
          <GlassButton type="submit" className="self-start" disabled={disable.busy}>
            {t.security.mfaStop}
          </GlassButton>
        </form>
      )}
    </GlassCard>
  );
}

function SessionsCard() {
  const { locale } = useLocale();
  const t = accountCopy[locale].security;
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: auth.sessions });
  const revoke = useAction(auth.revokeSession, { done: t.ended, refresh: [['sessions']] });

  return (
    <GlassCard className="flex flex-col gap-5">
      <h2 className="text-lg font-bold">{t.sessions}</h2>
      {revoke.error && <Notice tone="danger">{revoke.error}</Notice>}
      <QueryView query={sessions}>
        {(items) => (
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
        )}
      </QueryView>
    </GlassCard>
  );
}

function ActivityCard() {
  const { locale } = useLocale();
  const t = accountCopy[locale].security;
  const activity = useQuery({ queryKey: ['login-activity'], queryFn: auth.loginActivity });

  return (
    <GlassCard className="flex flex-col gap-5">
      <h2 className="text-lg font-bold">{t.activity}</h2>
      <QueryView query={activity}>
        {(items) => (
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
        )}
      </QueryView>
    </GlassCard>
  );
}
