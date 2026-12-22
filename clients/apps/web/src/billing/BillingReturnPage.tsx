import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PaymentTransactionStatus,
  billingApi,
  errorMessage,
  formatCurrency,
  formatDate,
} from '@yallabroker/core';
import { buttonClass, GlassButton, GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { CheckCircle2, Clock, Crown, FlaskConical, XCircle } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';

interface BillingReturnPageProps {
  mode: 'success' | 'failed';
}

/**
 * Paymob redirect return page.
 * SECURITY: NEVER trusts URL query parameters (?success=true) — strictly polls
 * GET /api/v1/billing/transactions/{tx} until the signed Paymob HMAC-SHA512 webhook settles!
 */
export function BillingReturnPage({ mode }: BillingReturnPageProps) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const txId = params.get('tx')?.trim() ?? '';
  const isSandboxHint = params.get('sandbox') === '1';

  const txQuery = useQuery({
    queryKey: ['billing', 'transaction', txId] as const,
    queryFn: () => billingApi.getTransactionById(txId),
    enabled: Boolean(txId),
    refetchInterval: (query) =>
      query.state.data?.status === PaymentTransactionStatus.Pending ? 2_500 : false,
  });

  const sandboxMutation = useMutation({
    mutationFn: () => billingApi.sandboxComplete(txId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['billing', 'transaction', txId] }),
        queryClient.invalidateQueries({ queryKey: ['billing', 'subscription'] }),
        queryClient.invalidateQueries({ queryKey: ['billing', 'transactions'] }),
      ]);
    },
  });

  if (!txId) {
    return (
      <GlassCard className="mx-auto flex max-w-xl flex-col items-center gap-4 py-10 text-center">
        <XCircle aria-hidden className="size-10 text-danger" />
        <h2 className="text-xl font-extrabold text-ink">
          {mode === 'failed'
            ? ar
              ? 'لم تكتمل عملية الدفع'
              : 'Payment Was Not Completed'
            : ar
              ? 'معرّف المعاملة غير موجود'
              : 'Missing Transaction Reference'}
        </h2>
        <Link to="/portal/billing" className={buttonClass()}>
          {ar ? 'العودة للاشتراكات والدفع' : 'Back to Billing'}
        </Link>
      </GlassCard>
    );
  }

  const tx = txQuery.data;

  return (
    <GlassCard className="mx-auto flex max-w-2xl flex-col gap-5 p-6 sm:p-8">
      {txQuery.isPending ? (
        <div role="status" className="flex flex-col items-center gap-3 py-8 text-center">
          <Clock aria-hidden className="size-10 animate-pulse text-ink-soft" />
          <h2 className="text-xl font-extrabold text-ink">
            {ar ? 'جارٍ التحقق من حالة الدفع من الخادم...' : 'Verifying payment status with server...'}
          </h2>
          <p className="text-sm text-ink-soft">
            {ar
              ? 'نحن ننتظر تأكيد Paymob الرسمي الموقّع (لا نعتمد على رابط العودة وحده).'
              : 'Waiting for signed Paymob HMAC webhook confirmation.'}
          </p>
        </div>
      ) : txQuery.isError ? (
        <Notice tone="danger">{errorMessage(txQuery.error, locale)}</Notice>
      ) : tx ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {tx.status === PaymentTransactionStatus.Succeeded ? (
                <CheckCircle2 aria-hidden className="size-9 text-emerald-600" />
              ) : tx.status === PaymentTransactionStatus.Failed || tx.status === PaymentTransactionStatus.Refunded ? (
                <XCircle aria-hidden className="size-9 text-danger" />
              ) : (
                <Clock aria-hidden className="size-9 text-amber-500" />
              )}
              <div>
                <h2 className="text-xl font-extrabold text-ink">
                  {tx.status === PaymentTransactionStatus.Succeeded
                    ? ar
                      ? 'تم تأكيد الدفع وتفعيل الاشتراك بنجاح!'
                      : 'Payment Verified & Subscription Activated!'
                    : tx.status === PaymentTransactionStatus.Failed
                      ? ar
                        ? 'فشلت عملية الدفع'
                        : 'Payment Failed'
                      : tx.status === PaymentTransactionStatus.Refunded
                        ? ar
                          ? 'المبلغ اترد والخدمة اتوقفت'
                          : 'Payment Refunded'
                      : ar
                        ? 'بانتظار تأكيد بوابة Paymob...'
                        : 'Awaiting Signed Paymob Confirmation...'}
                </h2>
                <p className="text-xs text-ink-soft">
                  {tx.planCode} · {tx.regionCode} ({tx.currencyCode})
                </p>
              </div>
            </div>
            <StatusPill
              tone={
                tx.status === PaymentTransactionStatus.Succeeded
                  ? 'success'
                  : tx.status === PaymentTransactionStatus.Failed
                    ? 'danger'
                    : tx.status === PaymentTransactionStatus.Refunded
                      ? 'neutral'
                      : 'gold'
              }
            >
              {tx.status === PaymentTransactionStatus.Succeeded
                ? ar
                  ? 'مكتمل'
                  : 'Succeeded'
                : tx.status === PaymentTransactionStatus.Failed
                  ? ar
                    ? 'فشل'
                    : 'Failed'
                  : tx.status === PaymentTransactionStatus.Refunded
                    ? ar
                      ? 'مسترد'
                      : 'Refunded'
                  : ar
                    ? 'قيد التأكيد'
                    : 'Pending'}
            </StatusPill>
          </div>

          <dl className="grid grid-cols-1 gap-3 rounded-2xl border border-hairline bg-surface/60 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-soft">{ar ? 'المبلغ المقفل' : 'Locked Amount'}</dt>
              <dd className="font-bold tabular-nums text-ink">
                {formatCurrency(tx.expectedAmountCents / 100, tx.currencyCode, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">{ar ? 'التاريخ' : 'Timestamp'}</dt>
              <dd className="font-semibold tabular-nums text-ink">
                {formatDate(tx.completedAtUtc ?? tx.createdAtUtc, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">{ar ? 'رقم المعاملة' : 'Transaction ID'}</dt>
              <dd className="truncate font-mono text-xs text-ink">{tx.id}</dd>
            </div>
            {tx.paymobTransactionId && (
              <div>
                <dt className="text-xs text-ink-soft">{ar ? 'مرجع Paymob' : 'Paymob Reference'}</dt>
                <dd className="font-mono text-xs text-ink">{tx.paymobTransactionId}</dd>
              </div>
            )}
          </dl>

          {tx.status === PaymentTransactionStatus.Succeeded && tx.planCode === 'BRK_VIP' && (
            <Notice tone="success">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Crown aria-hidden className="size-4" />
                {ar
                  ? 'تم تفعيل شارة شركة VIP المعتمدة وصلاحية الإطلاق المبكر (48 ساعة) لحساب شركتك تلقائياً!'
                  : 'Verified VIP Badge and 48-hour Platform VIP Early Access have been activated automatically!'}
              </span>
            </Notice>
          )}

          {tx.status === PaymentTransactionStatus.Failed && tx.failureReason && (
            <Notice tone="danger">{tx.failureReason}</Notice>
          )}

          {tx.status === PaymentTransactionStatus.Pending &&
            (isSandboxHint || import.meta.env.DEV || import.meta.env.VITE_GITHUB_DEMO === 'true') && (
              <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-hairline bg-surface-muted/40 p-4">
                <p className="text-xs text-ink-soft">
                  {ar
                    ? 'وضع Sandbox التجريبي: يمكنك محاكاة وصول Paymob Webhook الموقّع بـ HMAC-SHA512 لتأكيد المعاملة فوراً.'
                    : 'Sandbox QA Mode: simulate a signed Paymob HMAC-SHA512 webhook callback to complete this transaction.'}
                </p>
                {sandboxMutation.isError && (
                  <Notice tone="danger">{errorMessage(sandboxMutation.error, locale)}</Notice>
                )}
                <GlassButton
                  variant="mint"
                  disabled={sandboxMutation.isPending}
                  onClick={() => sandboxMutation.mutate()}
                >
                  <FlaskConical aria-hidden className="size-4" />
                  {sandboxMutation.isPending
                    ? ar
                      ? 'جارٍ إرسال Webhook موقّع...'
                      : 'Signing & Processing Webhook...'
                    : ar
                      ? 'محاكاة نجاح دفع Paymob (Sandbox)'
                      : 'Simulate Signed Paymob Payment (Sandbox)'}
                </GlassButton>
              </div>
            )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <Link to="/portal/billing" className={buttonClass({ variant: 'primary' })}>
              {ar ? 'العودة إلى لوحة الاشتراكات' : 'Back to Subscription & Billing'}
            </Link>
          </div>
        </>
      ) : null}
    </GlassCard>
  );
}
