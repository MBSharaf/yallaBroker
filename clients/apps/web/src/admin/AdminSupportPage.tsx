import { useQuery } from '@tanstack/react-query';
import { adminSupportApi, CompanyType, formatAgo, SupportTicketStatus, type SupportTicketStatusValue } from '@yallabroker/core';
import { cn, GlassButton, GlassCard, Lines, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { supportCopy } from '../support/copy';
import { TicketStatus, TicketThread } from '../support/TicketThread';
import { ADMIN_ANALYTICS_KEY } from './platformAdminQueries';

const QUEUE_KEY = ['admin', 'support'] as const;

export function AdminSupportPage() {
  const { ticketId } = useParams();
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const [status, setStatus] = useState<SupportTicketStatusValue>();
  const queue = useQuery({ queryKey: [...QUEUE_KEY, 'list', status ?? 'all'], queryFn: () => adminSupportApi.list(status), refetchInterval: 30_000 });

  return (
    <QueryView query={queue}>
      {({ tickets, openCount }) => {
        const openId = ticketId ?? tickets.items[0]?.id;
        return (
          <div className="s-row s-chat">
            <GlassCard className={cn('self-start p-3!', ticketId && 'max-md:hidden')}>
              <div className="s-hd px-2 pt-1">
                <h2 className="s-h2">{t.queue}</h2>
                <span className="s-sub">{openCount} {t.openCount}</span>
              </div>
              <div className="s-chips mb-2 px-1">
                {[undefined, SupportTicketStatus.Open, SupportTicketStatus.Answered, SupportTicketStatus.Solved].map((value) => (
                  <button key={value ?? 'all'} type="button" className="s-pill s-sm" aria-pressed={status === value} onClick={() => setStatus(value)}>
                    {value ? t.adminStatuses[value] : t.all}
                  </button>
                ))}
              </div>
              {tickets.items.length === 0 ? (
                <p className="s-sub py-8 text-center">{t.emptyQueue}</p>
              ) : (
                <ul className="s-list">
                  {tickets.items.map((ticket) => (
                    <li key={ticket.id} className="s-list">
                      <Link to={`/admin/support/${ticket.id}`} aria-current={ticket.id === openId ? 'true' : undefined}>
                        <span className="min-w-0 flex-1 font-medium">
                          {ticket.subject}
                          <small><bdi>{ticket.companyName}</bdi></small>
                        </span>
                        <TicketStatus status={ticket.status} forTeam />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>
            {openId && <Ticket key={openId} ticketId={openId} />}
          </div>
        );
      }}
    </QueryView>
  );
}

function Ticket({ ticketId }: { ticketId: string }) {
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const refresh = [QUEUE_KEY, ADMIN_ANALYTICS_KEY];
  const detail = useQuery({ queryKey: [...QUEUE_KEY, ticketId], queryFn: () => adminSupportApi.get(ticketId) });
  const send = useAction((message: string) => adminSupportApi.send(ticketId, message), { refresh: [...refresh] });
  const solve = useAction(() => adminSupportApi.solve(ticketId), { done: t.solved, refresh: [...refresh] });
  const data = detail.data;
  return (
    <>
      <div className="min-w-0">
        <Link to="/admin/support" className="s-pill s-sm mb-3 md:hidden!">{t.back}</Link>
        <QueryView query={detail} shape="thread">
          {(loaded) => (
            <TicketThread
              detail={loaded}
              forTeam
              quickReplies={t.quick}
              busy={send.busy}
              error={send.error ?? solve.error}
              onSend={(message, clear) => send.run(message, { onSuccess: clear })}
            />
          )}
        </QueryView>
      </div>
      {data && (
        <GlassCard className="flex flex-col gap-4 self-start">
          <h2 className="s-h2">{t.about}</h2>
          <Lines
            ruled
            items={[
              { label: t.company, value: <bdi>{data.ticket.companyName}</bdi> },
              { label: '', value: data.ticket.companyType === CompanyType.Developer ? t.developer : t.brokerage },
              { label: t.by, value: <bdi>{data.ticket.openedByName}</bdi> },
              { label: t.topic, value: t.topics[data.ticket.topic] },
              { label: t.since, value: formatAgo(data.ticket.createdAtUtc, locale) },
            ].filter((item) => item.label)}
          />
          {data.ticket.status !== SupportTicketStatus.Solved && (
            <GlassButton variant="warm" disabled={solve.busy} onClick={() => solve.run(undefined)}>{t.solve}</GlassButton>
          )}
        </GlassCard>
      )}
    </>
  );
}
