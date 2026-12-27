import { useQuery } from '@tanstack/react-query';
import { adminContactApi, ContactRequestStatus, formatAgo, type ContactRequest, type ContactRequestStatusValue } from '@yallabroker/core';
import { GlassButton, GlassCard, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';

const KEY = ['admin', 'contact-requests'] as const;

const copy = {
  en: {
    title: 'Contact requests',
    waiting: 'waiting',
    all: 'All',
    statuses: { [ContactRequestStatus.New]: 'Waiting', [ContactRequestStatus.Done]: 'Contacted' },
    empty: 'No requests here.',
    done: 'Mark as contacted',
    reopen: 'Move back to waiting',
    saved: 'Saved',
    by: 'Contacted by',
    topics: { sales: 'Sales', support: 'Support', billing: 'Billing', privacy: 'Privacy', complaint: 'Complaint', other: 'Other' },
  },
  ar: {
    title: 'طلبات التواصل',
    waiting: 'في الانتظار',
    all: 'الكل',
    statuses: { [ContactRequestStatus.New]: 'في الانتظار', [ContactRequestStatus.Done]: 'تم التواصل' },
    empty: 'لا توجد طلبات هنا.',
    done: 'تم التواصل',
    reopen: 'إرجاع للانتظار',
    saved: 'تم الحفظ',
    by: 'تواصل معه',
    topics: { sales: 'المبيعات', support: 'الدعم', billing: 'الفواتير', privacy: 'الخصوصية', complaint: 'شكوى', other: 'أخرى' },
  },
};

export function AdminRequestsPage() {
  const { locale } = useLocale();
  const t = copy[locale];
  const [status, setStatus] = useState<ContactRequestStatusValue>();
  const list = useQuery({ queryKey: [...KEY, status ?? 'all'], queryFn: () => adminContactApi.list(status), refetchInterval: 30_000 });

  return (
    <QueryView query={list}>
      {({ requests, newCount }) => (
        <GlassCard>
          <div className="s-hd">
            <h2 className="s-h2">{t.title}</h2>
            <span className="s-sub">{newCount} {t.waiting}</span>
          </div>
          <div className="s-chips mb-3">
            {[undefined, ContactRequestStatus.New, ContactRequestStatus.Done].map((value) => (
              <button key={value ?? 'all'} type="button" className="s-pill s-sm" aria-pressed={status === value} onClick={() => setStatus(value)}>
                {value ? t.statuses[value] : t.all}
              </button>
            ))}
          </div>
          {requests.items.length === 0 ? (
            <p className="s-sub py-8 text-center">{t.empty}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {requests.items.map((request) => <Request key={request.id} request={request} />)}
            </ul>
          )}
        </GlassCard>
      )}
    </QueryView>
  );
}

function Request({ request }: { request: ContactRequest }) {
  const { locale } = useLocale();
  const t = copy[locale];
  const isNew = request.status === ContactRequestStatus.New;
  const save = useAction(() => adminContactApi.setDone(request.id, isNew), { done: t.saved, refresh: [[...KEY]] });
  return (
    <li className="flex flex-col gap-2 border-t border-black/10 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong><bdi>{request.fullName}</bdi></strong>
        {request.companyName && <span className="s-sub"><bdi>{request.companyName}</bdi></span>}
        <span className="s-sub ms-auto">{t.topics[request.topic]} · {formatAgo(request.createdAtUtc, locale)} · <bdi>{request.reference}</bdi></span>
      </div>
      <div className="flex flex-wrap gap-4">
        {request.phoneNumber && <a className="s-link" dir="ltr" href={`tel:${request.phoneNumber}`}>{request.phoneNumber}</a>}
        <a className="s-link" dir="ltr" href={`mailto:${request.email}`}>{request.email}</a>
      </div>
      <p dir="auto" className="whitespace-pre-wrap">{request.message}</p>
      <div className="flex flex-wrap items-center gap-3">
        <GlassButton variant={isNew ? 'warm' : undefined} disabled={save.busy} onClick={() => save.run(undefined)}>{isNew ? t.done : t.reopen}</GlassButton>
        {request.handledByName && <span className="s-sub">{t.by} <bdi>{request.handledByName}</bdi></span>}
        {save.error && <span role="alert" className="s-sub">{save.error}</span>}
      </div>
    </li>
  );
}
