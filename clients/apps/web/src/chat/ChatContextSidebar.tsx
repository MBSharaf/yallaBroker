import { chatApi, formatDate, type ConversationDetail } from '@yallabroker/core';
import type { ChatCopy } from '@yallabroker/core/copy';
import { cn, GlassButton, GlassCard, Lines, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText, Star } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { RegisterCilModal } from '../crm/RegisterCilModal';
import { usePermissions } from '../portal/permissions';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { formatFileSize } from './chatStyles';

const copy = {
  en: { register: 'Register a client from this chat', rating: 'Rate the answers', rated: 'Thank you for the rating.', starsOf: (count: number) => `${count} of 5 stars` },
  ar: { register: 'سجل عميل من المحادثة', rating: 'تقييم الردود', rated: 'شكرًا على تقييمك.', starsOf: (count: number) => `${count} من 5 نجوم` },
};

interface ChatContextSidebarProps {
  detail: ConversationDetail;
  t: ChatCopy;
  isDeveloper: boolean;
}

const STARS = [1, 2, 3, 4, 5];

/** The broker rates how the company answered. The developer sees the stars but cannot change them. */
function Rating({ conversationId, stars, canRate }: { conversationId: string; stars: number | null; canRate: boolean }) {
  const { locale } = useLocale();
  const t = copy[locale];
  const rate = useAction((next: number) => chatApi.rate(conversationId, next), { done: t.rated, refresh: [['chat', 'detail', conversationId]] });
  return (
    <div className="s-hd mb-0">
      <span className="s-sub">{t.rating}</span>
      <span className="flex" role="group" aria-label={stars ? t.starsOf(stars) : t.rating}>
        {STARS.map((star) => (
          <button
            key={star}
            type="button"
            disabled={!canRate || rate.busy}
            aria-label={t.starsOf(star)}
            aria-pressed={star === stars}
            onClick={() => rate.run(star)}
            className="grid size-7 cursor-pointer place-items-center disabled:cursor-default"
          >
            <Star aria-hidden className={cn('size-4.5', stars !== null && star <= stars ? 'fill-[#5a45d6] text-[#5a45d6] dark:fill-[#c4b9ff] dark:text-[#c4b9ff]' : 'text-ink-soft')} />
          </button>
        ))}
      </span>
    </div>
  );
}

export function ChatContextSidebar({ detail, t, isDeveloper }: ChatContextSidebarProps) {
  const { locale } = useLocale();
  const { can } = usePermissions();
  const { userId } = useUser();
  const [registering, setRegistering] = useState(false);
  const { summary, takeoverHistory, sharedAttachments } = detail;
  const labels = t.contextPanel;
  const facts = [
    { label: labels.projectLabel, value: summary.contextProjectName },
    { label: labels.unitLabel, value: summary.contextUnitCode },
    { label: isDeveloper ? labels.brokerageLabel : labels.developerLabel, value: isDeveloper ? summary.brokerageName : summary.developerName },
    { label: labels.brokerLabel, value: summary.brokerDisplayName },
  ].filter((fact) => fact.value);

  return (
    <GlassCard className="flex flex-col gap-4">
      <h3 className="s-h2">{labels.title}</h3>
      <Lines ruled items={facts.map((fact) => ({ label: fact.label, value: <bdi>{fact.value}</bdi> }))} />
      {(!isDeveloper || summary.brokerRating !== null) && (
        <Rating conversationId={summary.id} stars={summary.brokerRating} canRate={!isDeveloper && can('broker_chat.send') && userId === summary.brokerUserId} />
      )}
      {summary.contextProjectId && (
        <Link
          to={isDeveloper ? `/portal/projects/${summary.contextProjectId}` : `/portal/marketplace/projects/${summary.contextProjectId}`}
          className="s-pill"
        >
          {t.actions.openProject}
        </Link>
      )}
      {!isDeveloper && can('pipeline.leads.create') && (
        <GlassButton type="button" variant="warm" onClick={() => setRegistering(true)}>{copy[locale].register}</GlassButton>
      )}

      <section>
        <h4 className="s-h3 mb-2">{labels.takeoverHistoryTitle}</h4>
        {takeoverHistory.length === 0 ? (
          <p className="s-sub">{labels.noTakeovers}</p>
        ) : (
          <ul className="s-log">
            {takeoverHistory.map((log) => (
              <li key={log.id}>
                <span>
                  <bdi className="font-medium">{log.employeeDisplayName}</bdi>
                  {log.handbackReason && <span className="s-sub block">{log.handbackReason}</span>}
                </span>
                {log.endedAtUtc ? <small>{formatDate(log.startedAtUtc, locale)}</small> : <StatusPill tone="success">{labels.ongoing}</StatusPill>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h4 className="s-h3 mb-2">{labels.sharedFilesTitle}</h4>
        {sharedAttachments.length === 0 ? (
          <p className="s-sub">{labels.noFiles}</p>
        ) : (
          <ul className="s-list">
            {sharedAttachments.map((file) => (
              <li key={file.id} className="s-list">
                <a href={file.downloadUrl} target="_blank" rel="noreferrer">
                  <FileText aria-hidden className="size-4.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <bdi className="block truncate">{file.fileName}</bdi>
                    <small>{formatFileSize(file.sizeBytes)}</small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      {registering && (
        <RegisterCilModal
          open
          onClose={() => setRegistering(false)}
          defaultDeveloperId={summary.developerTenantId}
          defaultProjectId={summary.contextProjectId ?? ''}
          defaultUnitId={summary.contextUnitId ?? ''}
        />
      )}
    </GlassCard>
  );
}
