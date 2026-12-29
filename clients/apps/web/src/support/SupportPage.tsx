import { useQuery } from '@tanstack/react-query';
import { SUPPORT_TOPICS, supportApi, type OpenSupportTicket } from '@yallabroker/core';
import { cn, GlassButton, GlassCard, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useNavigate, useParams, Link } from 'react-router';
import { onFields } from '../account/onFields';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { supportCopy } from './copy';
import { TicketStatus, TicketThread } from './TicketThread';

const SUPPORT_KEY = ['support'] as const;

export function SupportPage() {
  const { ticketId } = useParams();
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const tickets = useQuery({ queryKey: [...SUPPORT_KEY, 'list'], queryFn: supportApi.list });

  return (
    <div className="s-row">
      <QueryView query={tickets}>
        {(items) => {
          const openId = ticketId ?? items[0]?.id;
          return items.length === 0 ? (
            <GlassCard><p className="s-sub py-3">{t.none}</p></GlassCard>
          ) : (
            <div className="s-row s-rail">
              <GlassCard className={cn('self-start p-3!', ticketId && 'max-md:hidden')}>
                <h2 className="s-h2 mb-2 px-2 pt-1">{t.yours}</h2>
                <ul className="s-list">
                  {items.map((ticket) => (
                    <li key={ticket.id} className="s-list">
                      <Link to={`/portal/support/${ticket.id}`} aria-current={ticket.id === openId ? 'true' : undefined}>
                        <span className="min-w-0 flex-1 font-medium">
                          {ticket.subject}
                          <small dir="ltr" className="rtl:text-end">#{ticket.reference}</small>
                        </span>
                        <TicketStatus status={ticket.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </GlassCard>
              {openId && <Thread key={openId} ticketId={openId} />}
            </div>
          );
        }}
      </QueryView>
      <NewTicket />
    </div>
  );
}

function Thread({ ticketId }: { ticketId: string }) {
  const detail = useQuery({ queryKey: [...SUPPORT_KEY, ticketId], queryFn: () => supportApi.get(ticketId) });
  const send = useAction((message: string) => supportApi.send(ticketId, message), { refresh: [SUPPORT_KEY] });
  return (
    <QueryView query={detail} shape="thread">
      {(data) => (
        <TicketThread detail={data} busy={send.busy} error={send.error} onSend={(message, clear) => send.run(message, { onSuccess: clear })} />
      )}
    </QueryView>
  );
}

function NewTicket() {
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const navigate = useNavigate();
  const open = useAction((ticket: OpenSupportTicket) => supportApi.open(ticket), {
    done: t.sent,
    refresh: [SUPPORT_KEY],
    onDone: ({ ticket }) => void navigate(`/portal/support/${ticket.id}`),
  });
  return (
    <GlassCard>
      <h2 className="s-h2 mb-3">{t.open}</h2>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          const form = event.currentTarget;
          onFields<'subject' | 'topic' | 'message'>((fields) =>
            open.run({ ...fields, topic: fields.topic as OpenSupportTicket['topic'] }, { onSuccess: () => form.reset() }),
          )(event);
        }}
      >
        {open.error && <div className="sm:col-span-2"><Notice tone="danger">{open.error}</Notice></div>}
        <TextField name="subject" label={t.subject} maxLength={160} required />
        <SelectField name="topic" label={t.topic} options={SUPPORT_TOPICS.map((value) => ({ value, label: t.topics[value] }))} />
        <label className="grid gap-1.5 text-sm text-ink-soft sm:col-span-2">
          {t.message}
          <textarea name="message" rows={3} maxLength={4000} required className="rounded-panel border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink" />
        </label>
        <GlassButton type="submit" disabled={open.busy} className="justify-self-start">{t.opening}</GlassButton>
      </form>
    </GlassCard>
  );
}
