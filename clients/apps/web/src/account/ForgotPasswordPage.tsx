import { auth } from '@yallabroker/core';
import { GlassButton, Notice, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAction } from '../session/useAction';
import { AuthCard, linkClass } from './AuthCard';
import { accountCopy } from '@yallabroker/core/copy';
import { onFields } from './onFields';

export function ForgotPasswordPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const [sent, setSent] = useState(false);
  const send = useAction(auth.forgotPassword, { onDone: () => setSent(true) });

  return (
    <AuthCard
      title={t.forgotTitle}
      text={t.forgotText}
      footer={
        <Link to="/sign-in" className={linkClass}>
          {t.backToSignIn}
        </Link>
      }
    >
      {sent ? (
        <Notice tone="success">{t.linkSent}</Notice>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={onFields<'email'>(({ email }) => send.run(email))}
        >
          {send.error && <Notice tone="danger">{send.error}</Notice>}
          <TextField
            name="email"
            type="email"
            dir="ltr"
            label={t.email}
            autoComplete="username"
            required
          />
          <GlassButton type="submit" disabled={send.busy}>
            {t.sendLink}
          </GlassButton>
        </form>
      )}
    </AuthCard>
  );
}
