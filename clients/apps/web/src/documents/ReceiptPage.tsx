import { useQuery } from '@tanstack/react-query';
import { admin, adminBillingApi, billingApi, formatCurrency, formatDate, PaymentTransactionStatus, type PaymentTransaction } from '@yallabroker/core';
import { Notice, useLocale } from '@yallabroker/ui';
import { useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { documentCopy } from './copy';
import { PrintSheet } from './PrintSheet';

/** The receipt of one payment, for the company that paid it. */
export function ReceiptPage() {
  const { paymentId = '' } = useParams();
  const user = useUser();
  const payment = useQuery({ queryKey: ['billing', 'transaction', paymentId], queryFn: () => billingApi.getTransactionById(paymentId) });
  return <QueryView query={payment}>{(data) => <Receipt payment={data} companyName={user.companyName ?? ''} />}</QueryView>;
}

/** The same receipt, opened by the platform team. */
export function AdminReceiptPage() {
  const { companyId = '', paymentId = '' } = useParams();
  const receipt = useQuery({
    queryKey: ['admin', 'billing', 'receipt', companyId, paymentId],
    queryFn: async () => {
      const [company, billing] = await Promise.all([admin.company(companyId), adminBillingApi.company(companyId)]);
      return { name: company.name, payment: billing.payments.find(({ id }) => id === paymentId) };
    },
  });
  const { locale } = useLocale();
  return (
    <QueryView query={receipt}>
      {({ name, payment }) => (payment ? <Receipt payment={payment} companyName={name} /> : <Notice tone="danger">{documentCopy[locale].notPaid}</Notice>)}
    </QueryView>
  );
}

function Receipt({ payment, companyName }: { payment: PaymentTransaction; companyName: string }) {
  const { locale } = useLocale();
  const t = documentCopy[locale];
  const catalog = useQuery({ queryKey: ['billing', 'pricing', payment.regionCode], queryFn: () => billingApi.getPricing({ previewRegion: payment.regionCode }) }).data;
  const plans = catalog ? [...catalog.developerPlans, ...catalog.brokeragePlans] : [];
  const plan = [...plans, ...(catalog?.addOns ?? []), ...(catalog?.launchBoosts ?? [])].find(({ planCode }) => planCode === payment.planCode);
  const isPlan = plans.some(({ planCode }) => planCode === payment.planCode);
  const isRefunded = payment.status === PaymentTransactionStatus.Refunded;
  if (payment.status !== PaymentTransactionStatus.Succeeded && !isRefunded) return <Notice tone="gold">{t.notPaid}</Notice>;
  return (
    <PrintSheet
      title={t.receipt}
      number={payment.id.slice(-12).toUpperCase()}
      facts={[
        { label: t.paidBy, value: <bdi>{companyName}</bdi> },
        { label: t.paidOn, value: formatDate(payment.completedAtUtc ?? payment.createdAtUtc, locale) },
        { label: t.item, value: (locale === 'ar' ? plan?.nameAr : plan?.nameEn) ?? payment.planCode },
        { label: t.quantity, value: isPlan ? t.months(payment.quantity) : payment.quantity },
        ...(payment.discountCode ? [{ label: t.discount, value: <bdi dir="ltr">{payment.discountCode}</bdi> }] : []),
        ...(payment.paymobTransactionId ? [{ label: t.paymentNumber, value: <bdi dir="ltr">{payment.paymobTransactionId}</bdi> }] : []),
      ]}
      totals={[{ label: t.total, value: formatCurrency((payment.paidAmountCents ?? payment.expectedAmountCents) / 100, payment.currencyCode, locale) }]}
      note={isRefunded ? `${t.refunded} ${t.receiptNote}` : t.receiptNote}
    />
  );
}
