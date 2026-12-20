import { useQuery } from '@tanstack/react-query';
import { auth, errorMessage } from '@yallabroker/core';
import { buttonClass, Notice, useLocale } from '@yallabroker/ui';
import { Link, useSearchParams } from 'react-router';
import { AuthCard } from './AuthCard';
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
      <div className="flex flex-col gap-5">
        {!token && <Notice tone="danger">{t.missingToken}</Notice>}
        {token && verification.isPending && <Notice tone="gold">{t.verifying}</Notice>}
        {verification.isError && (
          <Notice tone="danger">{errorMessage(verification.error, locale)}</Notice>
        )}
        {verification.isSuccess && <Notice tone="success">{t.verifyDone}</Notice>}
        <Link to="/sign-in" className={buttonClass({ variant: 'glass' })}>
          {t.continue}
        </Link>
      </div>
    </AuthCard>
  );
}
