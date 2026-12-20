import { auth, isStrongPassword, team } from '@yallabroker/core';
import { buttonClass, GlassButton, Notice, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAction } from '../session/useAction';
import { AuthCard } from './AuthCard';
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
      {!token && <Notice tone="danger">{t.missingToken}</Notice>}
      {finished && (
        <div className="flex flex-col gap-5">
          <Notice tone="success">{joining ? t.joined : t.resetDone}</Notice>
          <Link to="/sign-in" className={buttonClass()}>
            {t.signIn}
          </Link>
        </div>
      )}
      {token && !finished && (
        <form
          className="flex flex-col gap-5"
          onSubmit={onFields<'password'>(({ password }) => {
            const strong = isStrongPassword(password);
            setWeak(!strong);
            if (strong) save.run(password);
          })}
        >
          {save.error && <Notice tone="danger">{save.error}</Notice>}
          <TextField
            name="password"
            type="password"
            dir="ltr"
            label={joining ? t.password : t.newPassword}
            hint={t.passwordHint}
            error={weak ? t.passwordHint : undefined}
            autoComplete="new-password"
            required
          />
          <GlassButton type="submit" disabled={save.busy}>
            {joining ? t.join : t.save}
          </GlassButton>
        </form>
      )}
    </AuthCard>
  );
}
