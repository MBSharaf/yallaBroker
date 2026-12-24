import { DealStatus, formatCurrency, type DealStatusValue, type DealSummary } from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { cn, StatusPill, useLocale } from '@yallabroker/ui';
import type { DragEvent } from 'react';
import { dealStatusTone } from './crmStyles';

const copy = {
  en: { label: 'Deal stages', contact: 'Contact', empty: 'No deals here', move: (stage: string) => `Move to ${stage}`, closed: 'Closed without a sale', done: 'Sold' },
  ar: { label: 'مراحل الصفقات', contact: 'تواصل', empty: 'مفيش صفقات هنا', move: (stage: string) => `انقل لـ ${stage}`, closed: 'اتقفلت من غير بيع', done: 'مبروك، اتباعت' },
};

/**
 * Deals that wait for the developer's answer have a column of their own. The steps after it are joined into one:
 * a card dropped there becomes "contacted".
 */
const COLUMNS: { target: DealStatusValue; includes: DealStatusValue[]; next?: DealStatusValue }[] = [
  { target: DealStatus.NewLead, includes: [DealStatus.NewLead, DealStatus.UnderReview], next: DealStatus.Accepted },
  { target: DealStatus.Contacted, includes: [DealStatus.Accepted, DealStatus.Contacted] },
  { target: DealStatus.Viewing, includes: [DealStatus.Viewing] },
  { target: DealStatus.Negotiation, includes: [DealStatus.Negotiation] },
  { target: DealStatus.Reserved, includes: [DealStatus.Reserved] },
  { target: DealStatus.Contracted, includes: [DealStatus.Contracted] },
  { target: DealStatus.Sold, includes: [DealStatus.Sold] },
];
const CLOSED: DealStatusValue[] = [DealStatus.Lost, DealStatus.Rejected];

interface DealBoardProps {
  deals: DealSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Without it the board is read-only, as brokerages see it. */
  onMove?: (deal: DealSummary, target: DealStatusValue) => void;
  busy?: boolean;
  /** The second line of a card: the brokerage for a developer, the developer for a brokerage. */
  partner: (deal: DealSummary) => string;
}

export function DealBoard({ deals, selectedId, onSelect, onMove, busy = false, partner }: DealBoardProps) {
  const { locale } = useLocale();
  const t = copy[locale];
  const stages = crmCopy[locale].dealStatuses;
  const closed = deals.filter((deal) => CLOSED.includes(deal.status));

  const drop = (target: DealStatusValue, includes: DealStatusValue[]) => (event: DragEvent) => {
    event.preventDefault();
    const deal = deals.find((item) => item.id === event.dataTransfer.getData('text/plain'));
    if (deal && !includes.includes(deal.status)) onMove?.(deal, target);
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="region" aria-label={t.label} tabIndex={0} className="s-kan">
        {COLUMNS.map(({ target, includes, next: answer }, index) => {
          const cards = deals.filter((deal) => includes.includes(deal.status));
          const next = answer ?? COLUMNS[index + 1]?.target;
          const title = target === DealStatus.Contacted ? t.contact : stages[target];
          return (
            <section
              key={target}
              aria-label={title}
              onDragOver={onMove && ((event) => event.preventDefault())}
              onDrop={onMove && drop(target, includes)}
            >
              <h2>
                {title}
                <span className="font-normal text-ink-soft tabular-nums">{cards.length}</span>
              </h2>
              {cards.length === 0 && <p className="s-sub px-2">{t.empty}</p>}
              {cards.map((deal) => (
                <article
                  key={deal.id}
                  draggable={onMove !== undefined && deal.status !== DealStatus.Sold}
                  onDragStart={(event) => event.dataTransfer.setData('text/plain', deal.id)}
                  className={cn(deal.id === selectedId && 'outline-2 outline-[#65FAC3]')}
                >
                  <button type="button" className="cursor-pointer text-start" onClick={() => onSelect(deal.id)}>
                    <b className="block font-semibold">
                      <bdi>{deal.unitCode ?? deal.projectName}</bdi>
                    </b>
                    <span className="block tabular-nums">{formatCurrency(deal.dealValue, deal.currencyCode, locale)}</span>
                    <small className="block"><bdi>{deal.customerFullName}</bdi></small>
                    <small className="block"><bdi>{partner(deal)}</bdi></small>
                    {deal.responsibleEmployeeDisplayName && <small className="block"><bdi>{deal.responsibleEmployeeDisplayName}</bdi></small>}
                  </button>
                  {onMove && next !== undefined && (
                    <button type="button" className="s-pill s-sm mt-1.5 w-full" disabled={busy} onClick={() => onMove(deal, next)}>
                      {t.move(stages[next] ?? '')}
                    </button>
                  )}
                  {deal.status === DealStatus.Sold && <StatusPill tone="lime" className="mt-1.5 justify-center">{t.done}</StatusPill>}
                </article>
              ))}
            </section>
          );
        })}
      </div>
      {closed.length > 0 && (
        <p className="s-chips s-sub">
          {t.closed}:
          {closed.map((deal) => (
            <button key={deal.id} type="button" className="cursor-pointer" onClick={() => onSelect(deal.id)}>
              <StatusPill tone={dealStatusTone(deal.status)}><bdi>{deal.unitCode ?? deal.dealReference}</bdi></StatusPill>
            </button>
          ))}
        </p>
      )}
    </div>
  );
}
