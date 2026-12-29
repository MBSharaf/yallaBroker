import { useQuery, useQueryClient } from '@tanstack/react-query';
import { billingApi, formatCurrency, formatDate, PaymentTransactionStatus, type Locale } from '@yallabroker/core';
import { burst, buttonClass, GlassButton, GlassCard, Lines, Notice, useLocale } from '@yallabroker/ui';
import { CheckCircle2, Clock, XCircle } from '@yallabroker/ui/icons';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';

const COPY = {
  en: {
    noNumber: 'We could not find this payment.', notDone: 'The payment was not completed.', back: 'Back to your plan', amount: 'Amount', date: 'Date', number: 'Payment number',
    [PaymentTransactionStatus.Pending]: ['We are checking the payment', 'This page updates by itself when the payment company confirms.'],
    [PaymentTransactionStatus.Succeeded]: ['The payment arrived', 'What you bought is on your account now.'],
    [PaymentTransactionStatus.Failed]: ['The payment did not go through', 'Nothing changed on your account. You can try again.'],
    [PaymentTransactionStatus.Refunded]: ['The money was returned', 'What you bought is off your account.'],
    trial: 'Card payment is not open yet, so no money is taken from you here. You can go on and see the result on your account.', finish: 'Go on without paying',
  },
  ar: {
    noNumber: 'مش لاقيين عملية الدفع دي.', notDone: 'الدفع ماكملش.', back: 'ارجع للاشتراك', amount: 'المبلغ', date: 'التاريخ', number: 'رقم العملية',
    [PaymentTransactionStatus.Pending]: ['بنتأكد من الدفع', 'الصفحة هتتحدث لوحدها أول ما شركة الدفع تأكد.'],
    [PaymentTransactionStatus.Succeeded]: ['الدفع وصل', 'اللي اشتريته بقى على حسابك.'],
    [PaymentTransactionStatus.Failed]: ['الدفع مانجحش', 'مفيش حاجة اتغيرت في حسابك. تقدر تجرب تاني.'],
    [PaymentTransactionStatus.Refunded]: ['الفلوس رجعت', 'اللي اشتريته اتشال من حسابك.'],
    trial: 'الدفع بالكارت لسه مش مفتوح، ومفيش فلوس هتتسحب منك هنا. تقدر تكمل وتشوف النتيجة على حسابك.', finish: 'كمّل من غير دفع',
  },
} satisfies Record<Locale, Record<string | number, string | string[]>>;

const celebrate = (element: Element | null) => burst(element, 'confetti');

/** The payment company sends the customer back here. Only the server's answer counts, never what the address says. */
export function BillingReturnPage({ mode }: { mode: 'success' | 'failed' }) {
  const { locale } = useLocale();
  const t = COPY[locale];
  const [params] = useSearchParams();
  const id = params.get('tx')?.trim() ?? '';
  const queryClient = useQueryClient();
  const payment = useQuery({
    queryKey: ['billing', 'transaction', id],
    queryFn: async () => {
      const tx = await billingApi.getTransactionById(id);
      // A new plan opens other features.
      if (tx.status === PaymentTransactionStatus.Succeeded) void queryClient.invalidateQueries({ queryKey: ['my-permissions'] });
      return tx;
    },
    enabled: id !== '',
    refetchInterval: (query) => (query.state.data?.status === PaymentTransactionStatus.Pending ? 2_500 : false),
  });
  const finish = useAction(() => billingApi.sandboxComplete(id), { refresh: [['billing']] });
  const canFinish = params.get('sandbox') === '1' || import.meta.env.DEV;
  const back = <Link to="/portal/billing" className={buttonClass()}>{t.back}</Link>;

  if (!id) return <Result icon={<XCircle className="size-7" />} title={mode === 'failed' ? t.notDone : t.noNumber}>{back}</Result>;
  return (
    <QueryView query={payment}>
      {(tx) => {
        const pending = tx.status === PaymentTransactionStatus.Pending;
        const [title, text] = t[tx.status] as [string, string];
        const Icon = pending ? Clock : tx.status === PaymentTransactionStatus.Succeeded ? CheckCircle2 : XCircle;
        return (
          <Result good={tx.status === PaymentTransactionStatus.Succeeded} icon={<Icon className="size-7" />} title={title} text={text}>
            <Lines
              ruled
              className="w-full text-start"
              items={[
                { label: t.amount, value: formatCurrency(tx.expectedAmountCents / 100, tx.currencyCode, locale) },
                { label: t.date, value: formatDate(tx.completedAtUtc ?? tx.createdAtUtc, locale) },
                { label: t.number, value: <bdi dir="ltr" className="wrap-anywhere">{tx.paymobTransactionId ?? tx.id}</bdi> },
              ]}
            />
            {tx.status === PaymentTransactionStatus.Failed && tx.failureReason && <Notice tone="danger">{tx.failureReason}</Notice>}
            {pending && canFinish && (
              <>
                <p className="s-note">{t.trial}</p>
                {finish.error && <Notice tone="danger">{finish.error}</Notice>}
                <GlassButton disabled={finish.busy} onClick={() => finish.run()}>{t.finish}</GlassButton>
              </>
            )}
            {!pending && back}
          </Result>
        );
      }}
    </QueryView>
  );
}

function Result({ good = false, icon, title, text, children }: { good?: boolean; icon: ReactNode; title: string; text?: string; children: ReactNode }) {
  return (
    <GlassCard className="mx-auto flex max-w-lg flex-col items-center gap-4 py-8 text-center">
      <span ref={good ? celebrate : undefined} aria-hidden className="s-on grid size-14 place-items-center rounded-full">{icon}</span>
      <div role="status">
        <h2 className="s-h2 text-xl">{title}</h2>
        {text && <p className="s-sub mt-1">{text}</p>}
      </div>
      {children}
    </GlassCard>
  );
}
