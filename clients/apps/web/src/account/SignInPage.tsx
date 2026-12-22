import { useQueryClient } from '@tanstack/react-query';
import { auth, type LoginOutcomeResponse } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Field } from '../public/Field';
import { buttonLook } from '../public/parts';
import { currentUserQuery, destinationFor } from '../session/session';
import { useAction } from '../session/useAction';
import { AuthCard, FormError } from './AuthCard';
import { CodeField } from './CodeField';
import { accountCopy } from '@yallabroker/core/copy';
import { onFields } from './onFields';
import { signedOutCopy } from './signedOutCopy';

const DEVICE_NAME = 'Web browser';

export function SignInPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const site = signedOutCopy[locale];
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [challenge, setChallenge] = useState<string>();

  const onDone = (result: LoginOutcomeResponse) => {
    if (result.mfaChallengeToken) {
      setChallenge(result.mfaChallengeToken);
    } else if (result.user) {
      queryClient.clear();
      queryClient.setQueryData(currentUserQuery.queryKey, result.user);
      void navigate(destinationFor(result.user, params.get('next')), { replace: true });
    }
  };
  const signIn = useAction(
    (input: { email: string; password: string }) =>
      auth.login(input.email, input.password, DEVICE_NAME),
    { onDone },
  );
  const verify = useAction(
    (code: string) => auth.completeMfa(challenge ?? '', code, DEVICE_NAME),
    { onDone },
  );

  if (challenge) {
    return (
      <AuthCard
        title={t.mfaTitle}
        text={t.mfaText}
        footer={
          <button
            type="button"
            className="pub-link"
            onClick={() => {
              setChallenge(undefined);
              verify.reset();
            }}
          >
            {t.startOver}
          </button>
        }
      >
        <form className="pub-form is-one" onSubmit={onFields<'code'>(({ code }) => verify.run(code))}>
          <FormError>{verify.error}</FormError>
          <CodeField label={t.code} />
          <button type="submit" disabled={verify.busy} className={buttonLook()}>
            {t.verify}
          </button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={site.signInTitle}
      text={site.signInText}
      footer={
        <>
          <Link to="/forgot-password" className="pub-link">
            {site.forgot}
          </Link>
          <Link to="/apply" className="pub-link">
            {site.register}
          </Link>
        </>
      }
    >
      <form className="pub-form is-one" onSubmit={onFields<'email' | 'password'>(signIn.run)}>
        <FormError>{signIn.error}</FormError>
        <Field name="email" type="email" dir="ltr" label={t.email} autoComplete="username" placeholder="name@company.com" required />
        <Field name="password" type="password" dir="ltr" label={t.password} autoComplete="current-password" required />
        <button type="submit" disabled={signIn.busy} className={buttonLook()}>
          {site.signIn}
        </button>
      </form>
    </AuthCard>
  );
}
