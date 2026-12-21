import { useQueryClient } from '@tanstack/react-query';
import { auth, type LoginOutcomeResponse } from '@yallabroker/core';
import { cn, GlassButton, Notice, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { currentUserQuery, destinationFor } from '../session/session';
import { useAction } from '../session/useAction';
import { AuthCard, linkClass } from './AuthCard';
import { CodeField } from './CodeField';
import { accountCopy } from '@yallabroker/core/copy';
import { onFields } from './onFields';

const DEVICE_NAME = 'Web browser';

export function SignInPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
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
            className={cn('cursor-pointer', linkClass)}
            onClick={() => {
              setChallenge(undefined);
              verify.reset();
            }}
          >
            {t.startOver}
          </button>
        }
      >
        <form
          className="flex flex-col gap-5"
          onSubmit={onFields<'code'>(({ code }) => verify.run(code))}
        >
          {verify.error && <Notice tone="danger">{verify.error}</Notice>}
          <CodeField label={t.code} />
          <GlassButton type="submit" disabled={verify.busy}>
            {t.verify}
          </GlassButton>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t.signIn}
      text={t.signInText}
      footer={
        <>
          {t.noAccount}{' '}
          <Link to="/apply" className={linkClass}>
            {t.apply}
          </Link>
        </>
      }
    >
      <form className="flex flex-col gap-5" onSubmit={onFields<'email' | 'password'>(signIn.run)}>
        {signIn.error && <Notice tone="danger">{signIn.error}</Notice>}
        <TextField
          name="email"
          type="email"
          dir="ltr"
          label={t.email}
          autoComplete="username"
          required
        />
        <TextField
          name="password"
          type="password"
          dir="ltr"
          label={t.password}
          autoComplete="current-password"
          required
        />
        <GlassButton type="submit" disabled={signIn.busy}>
          {t.signIn}
        </GlassButton>
        <Link to="/forgot-password" className={cn('text-center text-sm', linkClass)}>
          {t.forgot}
        </Link>
      </form>
    </AuthCard>
  );
}
