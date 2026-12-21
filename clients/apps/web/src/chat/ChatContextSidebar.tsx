import { formatDate, type ConversationDetail } from '@yallabroker/core';
import type { ChatCopy } from '@yallabroker/core/copy';
import { GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { ArrowUpRight, Building2, FileText, FolderKanban, History, Paperclip, UserCheck } from 'lucide-react';
import { Link } from 'react-router';
import { formatFileSize } from './chatStyles';

interface ChatContextSidebarProps {
  detail: ConversationDetail;
  t: ChatCopy;
  isDeveloper: boolean;
}

export function ChatContextSidebar({ detail, t, isDeveloper }: ChatContextSidebarProps) {
  const { locale } = useLocale();
  const { summary, takeoverHistory, sharedAttachments } = detail;

  return (
    <aside className="flex flex-col gap-4">
      <GlassCard className="flex flex-col gap-3">
        <h3 className="text-sm font-extrabold">{t.contextPanel.title}</h3>

        <dl className="flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-soft">{t.contextPanel.developerLabel}</dt>
            <dd className="flex items-center gap-1 font-semibold">
              <Building2 aria-hidden className="size-3.5 text-emerald-deep" />
              {summary.developerName}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-soft">{t.contextPanel.brokerageLabel}</dt>
            <dd className="font-semibold">{summary.brokerageName}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-soft">{t.contextPanel.brokerLabel}</dt>
            <dd className="font-semibold">{summary.brokerDisplayName}</dd>
          </div>
        </dl>

        {summary.contextProjectId && summary.contextProjectName && (
          <div className="rounded-xl border border-hairline bg-surface-subtle p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-soft">
              <FolderKanban aria-hidden className="size-3.5 text-emerald-deep" />
              {t.contextPanel.projectLabel}
            </div>
            <p className="mt-1 text-sm font-bold">{summary.contextProjectName}</p>
            {summary.contextUnitCode && (
              <p className="mt-0.5 text-xs text-ink-soft">
                {t.contextPanel.unitLabel}: <span className="font-semibold text-ink">{summary.contextUnitCode}</span>
              </p>
            )}
            <Link
              to={
                isDeveloper
                  ? `/portal/projects/${summary.contextProjectId}`
                  : `/portal/marketplace/projects/${summary.contextProjectId}`
              }
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-deep hover:underline"
            >
              {t.actions.openProject}
              <ArrowUpRight aria-hidden className="size-3.5" />
            </Link>
          </div>
        )}
      </GlassCard>

      <GlassCard className="flex flex-col gap-3">
        <div className="flex items-center gap-1.5">
          <History aria-hidden className="size-4 text-emerald-deep" />
          <h3 className="text-sm font-extrabold">{t.contextPanel.takeoverHistoryTitle}</h3>
        </div>
        {takeoverHistory.length === 0 ? (
          <p className="text-xs text-ink-soft">{t.contextPanel.noTakeovers}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {takeoverHistory.map((log) => (
              <li key={log.id} className="rounded-xl border border-hairline p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-bold">
                    <UserCheck aria-hidden className="size-3.5 text-emerald-deep" />
                    {log.employeeDisplayName}
                  </span>
                  {!log.endedAtUtc && <StatusPill tone="success">{t.contextPanel.ongoing}</StatusPill>}
                </div>
                <p className="mt-1 text-[11px] text-ink-soft">
                  {formatDate(log.startedAtUtc, locale)}
                  {log.endedAtUtc ? ` → ${formatDate(log.endedAtUtc, locale)}` : ''}
                </p>
                {log.handbackReason && (
                  <p className="mt-1 text-[11px] text-ink">{log.handbackReason}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      <GlassCard className="flex flex-col gap-3">
        <div className="flex items-center gap-1.5">
          <Paperclip aria-hidden className="size-4 text-emerald-deep" />
          <h3 className="text-sm font-extrabold">{t.contextPanel.sharedFilesTitle}</h3>
        </div>
        {sharedAttachments.length === 0 ? (
          <p className="text-xs text-ink-soft">{t.contextPanel.noFiles}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sharedAttachments.map((att) => (
              <li key={att.id}>
                <a
                  href={att.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline px-2.5 py-2 text-xs transition hover:border-emerald-deep"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold">
                    <FileText aria-hidden className="size-3.5 shrink-0 text-emerald-deep" />
                    <span className="truncate">{att.fileName}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-soft">{formatFileSize(att.sizeBytes)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </aside>
  );
}
