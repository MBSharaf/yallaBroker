import { formatAgo, SupportTicketStatus, type SupportTicketDetail } from '@yallabroker/core';
import { cn, GlassButton, GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { useState, type FormEvent } from 'react';
import { supportCopy } from './copy';

const TONE = { [SupportTicketStatus.Open]: 'vip', [SupportTicketStatus.Answered]: 'gold', [SupportTicketStatus.Solved]: 'success' } as const;

export function TicketStatus({ status, forTeam = false }: { status: SupportTicketDetail['ticket']['status']; forTeam?: boolean }) {
  const { locale } = useLocale();
  const t = supportCopy[locale];
  return <StatusPill tone={TONE[status]}>{(forTeam ? t.adminStatuses : t.statuses)[status]}</StatusPill>;
}

interface TicketThreadProps {
  detail: SupportTicketDetail;
  /** The platform team's side: its own messages sit on its side, and names are shown. */
  forTeam?: boolean;
  quickReplies?: string[];
  busy: boolean;
  error?: string;
  onSend: (message: string, clear: () => void) => void;
}

export function TicketThread({ detail: { ticket, messages }, forTeam = false, quickReplies = [], busy, error, onSend }: TicketThreadProps) {
  const { locale } = useLocale();
  const t = supportCopy[locale];
  const [draft, setDraft] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim()) onSend(draft.trim(), () => setDraft(''));
  };
  return (
    <GlassCard className="flex min-h-96 flex-col">
      <div className="s-hd">
        <h2 className="s-h2 min-w-0 wrap-anywhere">{ticket.subject}</h2>
        <TicketStatus status={ticket.status} forTeam={forTeam} />
      </div>
      <ol className="s-msgs flex-1">
        {messages.map((message) => (
          <li key={message.id} className={cn('s-msg', message.isFromPlatform ? (forTeam ? 'hu' : 'ai') : 'b')}>
            <small>{message.isFromPlatform ? (forTeam ? message.authorName : t.team) : forTeam ? message.authorName : t.you}</small>
            <p dir="auto" className="whitespace-pre-wrap">{message.body}</p>
            <small className="mt-1 mb-0! opacity-75">{formatAgo(message.createdAtUtc, locale)}</small>
          </li>
        ))}
      </ol>
      {error && <Notice tone="danger">{error}</Notice>}
      {quickReplies.length > 0 && (
        <div className="s-chips my-2">
          {quickReplies.map((text) => <button key={text} type="button" className="s-pill s-sm" onClick={() => setDraft(text)}>{text}</button>)}
        </div>
      )}
      <form className="mt-2 flex items-end gap-2" onSubmit={submit}>
        <textarea
          aria-label={t.write}
          placeholder={t.write}
          rows={2}
          maxLength={4000}
          dir="auto"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-0 flex-1 rounded-panel border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink"
        />
        <GlassButton type="submit" disabled={busy || !draft.trim()}>{t.send}</GlassButton>
      </form>
    </GlassCard>
  );
}
