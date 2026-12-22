import { auth } from '@yallabroker/core';
import { accountCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { ClosedNote } from '../public/contacts';
import { Field } from '../public/Field';
import { isClosed } from '../public/pages';
import { buttonLook } from '../public/parts';
import { useAction } from '../session/useAction';
import { AuthCard, FormError } from './AuthCard';
import { onFields } from './onFields';
import { signedOutCopy } from './signedOutCopy';

export function ForgotPasswordPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const site = signedOutCopy[locale];
  const [sent, setSent] = useState(false);
  const send = useAction(auth.forgotPassword, { onDone: () => setSent(true) });

  return (
    <AuthCard
      title={site.forgotTitle}
      tone="lavender"
      text={site.forgotText}
      view="entrance"
      footer={
        <Link to="/sign-in" className="pub-link">
          {site.back}
        </Link>
      }
    >
      {sent ? (
        <p role="status" className="pub-note is-good">
          {t.linkSent}
        </p>
      ) : (
        <form className="pub-form is-one" onSubmit={onFields<'email'>(({ email }) => send.run(email))}>
          {isClosed && <ClosedNote />}
          <FormError>{send.error}</FormError>
          <Field name="email" type="email" dir="ltr" label={t.email} autoComplete="username" placeholder="name@company.com" required />
          <button type="submit" disabled={send.busy || isClosed} className={buttonLook()}>
            {t.sendLink}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
