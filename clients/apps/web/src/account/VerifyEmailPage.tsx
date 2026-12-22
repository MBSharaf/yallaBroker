import { useQuery } from '@tanstack/react-query';
import { auth, errorMessage } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { useSearchParams } from 'react-router';
import { ButtonLink } from '../public/parts';
import { AuthCard, FormError } from './AuthCard';
import { accountCopy } from '@yallabroker/core/copy';

export function VerifyEmailPage() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const token = useSearchParams()[0].get('token');

  // A query, not an effect: the link works once, and StrictMode would send an effect twice.
  const verification = useQuery({
    queryKey: ['verify-email', token],
    queryFn: () => auth.verifyEmail(token ?? '').then(() => true),
    enabled: token !== null,
    retry: false,
    staleTime: Infinity,
  });

  return (
    <AuthCard title={t.verifyTitle}>
      {!token && <FormError>{t.missingToken}</FormError>}
      {token && verification.isPending && (
        <p role="status" className="pub-note">
          {t.verifying}
        </p>
      )}
      {verification.isError && <FormError>{errorMessage(verification.error, locale)}</FormError>}
      {verification.isSuccess && (
        <p role="status" className="pub-note is-good">
          {t.verifyDone}
        </p>
      )}
      <ButtonLink to="/sign-in">{t.continue}</ButtonLink>
    </AuthCard>
  );
}
