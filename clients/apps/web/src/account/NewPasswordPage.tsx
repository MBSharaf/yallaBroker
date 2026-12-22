import { auth, isStrongPassword, team } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Field } from '../public/Field';
import { ButtonLink, buttonLook } from '../public/parts';
import { useAction } from '../session/useAction';
import { AuthCard, FormError } from './AuthCard';
import { accountCopy } from '@yallabroker/core/copy';
import { onFields } from './onFields';

interface NewPasswordPageProps {
  /** Both emailed links end in "choose a password": resetting one, and joining a team. */
  purpose: 'reset' | 'invitation';
}

export function NewPasswordPage({ purpose }: NewPasswordPageProps) {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const token = useSearchParams()[0].get('token');
  const [finished, setFinished] = useState(false);
  const [weak, setWeak] = useState(false);
  const joining = purpose === 'invitation';

  const save = useAction(
    (password: string): Promise<unknown> =>
      joining
        ? team.acceptInvitation(token ?? '', password)
        : auth.resetPassword(token ?? '', password),
    { onDone: () => setFinished(true) },
  );

  return (
    <AuthCard
      title={joining ? t.inviteTitle : t.resetTitle}
      text={joining && !finished ? t.inviteText : undefined}
    >
      {!token && <FormError>{t.missingToken}</FormError>}
      {finished && (
        <>
          <p role="status" className="pub-note is-good">
            {joining ? t.joined : t.resetDone}
          </p>
          <ButtonLink to="/sign-in">{t.signIn}</ButtonLink>
        </>
      )}
      {token && !finished && (
        <form
          className="pub-form is-one"
          onSubmit={onFields<'password'>(({ password }) => {
            const strong = isStrongPassword(password);
            setWeak(!strong);
            if (strong) save.run(password);
          })}
        >
          <FormError>{save.error}</FormError>
          <Field
            name="password"
            type="password"
            dir="ltr"
            label={joining ? t.password : t.newPassword}
            hint={t.passwordHint}
            error={weak ? t.passwordHint : undefined}
            autoComplete="new-password"
            required
          />
          <button type="submit" disabled={save.busy} className={buttonLook()}>
            {joining ? t.join : t.save}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
