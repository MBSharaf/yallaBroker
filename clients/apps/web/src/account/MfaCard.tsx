import { ActorType, auth } from '@yallabroker/core';
import { accountCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { useSignOut, useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { CodeField } from './CodeField';
import { onFields } from './onFields';

export function MfaCard() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const { mfaEnabled, actorType } = useUser();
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
        <h2 className="text-lg font-semibold">{t.security.mfa}</h2>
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
              <bdi dir="ltr" className="tabular-nums font-semibold break-all">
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
      {mfaEnabled && !stopping && actorType !== ActorType.PlatformAdmin && (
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
