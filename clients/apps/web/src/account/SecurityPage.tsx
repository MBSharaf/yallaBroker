import { auth } from '@yallabroker/core';
import { accountCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, useLocale } from '@yallabroker/ui';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { LoginActivityCard } from './LoginActivityCard';
import { MfaCard } from './MfaCard';
import { SessionsCard } from './SessionsCard';

export function SecurityPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale].security;
  const user = useUser();
  const resend = useAction(auth.resendVerification, { done: t.resent });

  return (
    <div className="flex flex-col gap-6">
      {user.mustSetUpMfa && <Notice tone="gold">{t.mfaRequired}</Notice>}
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
      <LoginActivityCard />
    </div>
  );
}
