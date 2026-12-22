import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  crmApi,
  DEAL_STAGES_ORDERED,
  DealDocumentCategory,
  DealStatus,
  errorMessage,
  formatAgo,
  formatCurrency,
  formatDate,
  type DealDocumentCategoryValue,
  type DealStatusValue,
  type DealSummary,
} from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import {
  cn,
  GlassButton,
  GlassCard,
  Notice,
  StatusPill,
  useLocale,
  useToast,
} from '@yallabroker/ui';
import {
  FileText,
  Lock,
  MessageSquarePlus,
  Search,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { dealStatusTone } from './crmStyles';
import { CRM_KEY, crmDealDetailQuery, crmDealsQuery } from './queries';

export function CrmDealsPage() {
  const { dealId: routeDealId } = useParams();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const { can } = usePermissions();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(routeDealId ?? null);

  const [nextStage, setNextStage] = useState<string>('');
  const [stageReason, setStageReason] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteInternal, setNoteInternal] = useState(false);
  const [docCategory, setDocCategory] = useState<DealDocumentCategoryValue>(DealDocumentCategory.ReservationForm);
  const [docInternal, setDocInternal] = useState(false);

  const list = useQuery(
    crmDealsQuery({
      search: search.trim() || undefined,
      status: statusFilter ? (Number(statusFilter) as DealStatusValue) : undefined,
    }),
  );

  const activeDealId = selectedId ?? list.data?.items[0]?.id ?? null;
  const detail = useQuery({
    ...crmDealDetailQuery(activeDealId ?? ''),
    enabled: activeDealId !== null,
  });

  // Each step waits for the deal's reload, so that the next one carries its new version and is not refused as a conflict.
  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    return queryClient.invalidateQueries({ queryKey: CRM_KEY });
  };

  const stageMutation = useMutation({
    mutationFn: ({ id, target, reason, rowVersion }: { id: string; target: DealStatusValue; reason?: string; rowVersion: string }) =>
      crmApi.transitionDealStatus(id, { targetStatus: target, reason: reason?.trim() || null, rowVersion }),
    onSuccess: (updated) => {
      setNextStage('');
      setStageReason('');
      toast(
        locale === 'ar'
          ? `تم تحديث مرحلة الصفقة إلى: ${t.dealStatuses[updated.status]}`
          : `Deal moved to: ${t.dealStatuses[updated.status]}`,
        'success',
      );
      return invalidateAll();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const noteMutation = useMutation({
    mutationFn: ({ id, content, isInternal }: { id: string; content: string; isInternal: boolean }) =>
      crmApi.addDealNote(id, { content, isInternal }),
    onSuccess: () => {
      setNoteContent('');
      setNoteInternal(false);
      return invalidateAll();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const uploadDocMutation = useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) =>
      crmApi.uploadDealDocument(
        id,
        { name: file.name, type: file.type, size: file.size, body: file },
        docCategory,
        docInternal,
      ),
    onSuccess: () => {
      toast(locale === 'ar' ? 'تم رفع مستند الصفقة بنجاح.' : 'Deal document uploaded.', 'success');
      return invalidateAll();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const handleFileChange = (dealId: string) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    uploadDocMutation.mutate({ id: dealId, file });
  };

  const handleNoteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeDealId || !noteContent.trim()) return;
    noteMutation.mutate({ id: activeDealId, content: noteContent.trim(), isInternal: noteInternal });
  };

  return (
    <div className="flex flex-col gap-6">
      <Notice tone="gold">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert aria-hidden className="size-4 shrink-0" />
          {t.developerCrm.unitLockNotice}
        </span>
      </Notice>

      <GlassCard className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.developerCrm.searchPlaceholder}
            className="w-full rounded-panel border border-hairline bg-canvas py-2 ps-9 pe-3 text-sm text-ink"
          />
        </div>
        <select
          aria-label={t.developerCrm.allStatuses}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
        >
          <option value="">{t.developerCrm.allStatuses}</option>
          {DEAL_STAGES_ORDERED.map((st) => (
            <option key={st} value={st}>
              {t.dealStatuses[st]}
            </option>
          ))}
        </select>
      </GlassCard>

      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="flex flex-col gap-2 lg:col-span-5">
          <QueryView query={list}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-soft">{t.developerCrm.emptyDeals}</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {page.items.map((deal) => (
                    <DealRow
                      key={deal.id}
                      deal={deal}
                      active={deal.id === activeDealId}
                      onSelect={() => {
                        setSelectedId(deal.id);
                        setNextStage('');
                      }}
                    />
                  ))}
                </ul>
              )
            }
          </QueryView>
        </GlassCard>

        <GlassCard className="flex flex-col gap-5 lg:col-span-7">
          {!activeDealId ? (
            <p className="py-12 text-center text-sm text-ink-soft">{t.developerCrm.selectDealHint}</p>
          ) : (
            <QueryView query={detail}>
              {(data) => {
                const { summary } = data;
                const chosenStage = nextStage ? (Number(nextStage) as DealStatusValue) : summary.status;
                const requiresReason = chosenStage === DealStatus.Lost || chosenStage === DealStatus.Rejected;
                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                      <div>
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-deep">{summary.dealReference}</span>
                          <StatusPill tone={dealStatusTone(summary.status)}>
                            {t.dealStatuses[summary.status]}
                          </StatusPill>
                        </div>
                        <h2 className="text-xl font-extrabold">{summary.customerFullName}</h2>
                        <p className="text-sm font-bold text-emerald-deep tabular-nums">
                          {formatCurrency(summary.dealValue, summary.currencyCode, locale)}
                        </p>
                      </div>
                      <span className="text-xs text-ink-soft">{formatDate(summary.createdAtUtc, locale)}</span>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 rounded-panel border border-hairline bg-canvas p-4 text-sm sm:grid-cols-3">
                      <MetaField label={t.fields.brokerage} value={summary.brokerageName} />
                      <MetaField label={t.fields.broker} value={summary.brokerDisplayName} />
                      <MetaField label={t.fields.project} value={summary.projectName} />
                      <MetaField label={t.fields.unit} value={summary.unitCode ?? '—'} />
                      <MetaField label={t.fields.phone} value={<bdi dir="ltr">{summary.customerPhone}</bdi>} />
                      <MetaField
                        label={t.fields.assigned}
                        value={summary.responsibleEmployeeDisplayName ?? t.fields.unassigned}
                      />
                    </dl>

                    {can('deals.status.manage') && (
                      <div className="flex flex-col gap-3 rounded-panel border border-emerald-deep/25 bg-mint-tint/25 p-4">
                        <p className="text-xs font-extrabold text-emerald-deep">
                          {t.developerCrm.actions.changeStage}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={t.developerCrm.actions.changeStage}
                            value={nextStage || String(summary.status)}
                            onChange={(e) => setNextStage(e.target.value)}
                            className="min-w-44 flex-1 rounded-panel border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                          >
                            {DEAL_STAGES_ORDERED.map((st) => (
                              <option key={st} value={st}>
                                {t.dealStatuses[st]}
                              </option>
                            ))}
                          </select>
                          <GlassButton
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={
                              stageMutation.isPending ||
                              chosenStage === summary.status ||
                              (requiresReason && !stageReason.trim())
                            }
                            onClick={() =>
                              stageMutation.mutate({
                                id: summary.id,
                                target: chosenStage,
                                reason: stageReason,
                                rowVersion: summary.rowVersion,
                              })
                            }
                          >
                            {t.developerCrm.actions.applyStage}
                          </GlassButton>
                        </div>
                        {requiresReason && (
                          <input
                            type="text"
                            value={stageReason}
                            onChange={(e) => setStageReason(e.target.value)}
                            placeholder={t.developerCrm.actions.reasonPlaceholder}
                            className="rounded-panel border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                          />
                        )}
                      </div>
                    )}

                    <section className="flex flex-col gap-3">
                      <h3 className="text-sm font-extrabold">{t.documents.title}</h3>
                      {can('deals.documents.manage') && (
                        <div className="flex flex-wrap items-center gap-2 rounded-panel border border-hairline bg-canvas p-3">
                          <select
                            aria-label={t.documents.title}
                            value={docCategory}
                            onChange={(e) => setDocCategory(Number(e.target.value) as DealDocumentCategoryValue)}
                            className="rounded-panel border border-hairline bg-surface px-2.5 py-1.5 text-xs text-ink"
                          >
                            {Object.values(DealDocumentCategory).map((c) => (
                              <option key={c} value={c}>
                                {t.documentCategories[c]}
                              </option>
                            ))}
                          </select>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft">
                            <input
                              type="checkbox"
                              checked={docInternal}
                              onChange={(e) => setDocInternal(e.target.checked)}
                            />
                            {t.developerCrm.actions.internalDocToggle}
                          </label>
                          <label className="ms-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-deep px-3 py-1.5 text-xs font-bold text-white">
                            <Upload aria-hidden className="size-3.5" />
                            {t.developerCrm.actions.uploadDoc}
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              className="sr-only"
                              disabled={uploadDocMutation.isPending}
                              onChange={handleFileChange(summary.id)}
                            />
                          </label>
                        </div>
                      )}
                      {data.documents.length === 0 ? (
                        <p className="text-xs text-ink-soft">{t.documents.empty}</p>
                      ) : (
                        <ul className="divide-y divide-hairline rounded-panel border border-hairline bg-canvas px-3">
                          {data.documents.map((doc) => (
                            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                              <div className="flex min-w-0 items-center gap-2">
                                <FileText aria-hidden className="size-4 shrink-0 text-emerald-deep" />
                                <span className="truncate font-semibold">{doc.fileName}</span>
                                <StatusPill tone={doc.isInternal ? 'gold' : 'neutral'}>
                                  {doc.isInternal ? t.documents.internalBadge : t.documents.sharedBadge}
                                </StatusPill>
                              </div>
                              <a
                                href={doc.downloadUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-bold text-emerald-deep hover:underline"
                              >
                                {t.documents.download}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="flex flex-col gap-3">
                      <h3 className="text-sm font-extrabold">{t.notes.title}</h3>
                      {can('deals.edit') && (
                        <form className="flex flex-col gap-2" onSubmit={handleNoteSubmit}>
                          <textarea
                            rows={2}
                            value={noteContent}
                            onChange={(e) => setNoteContent(e.target.value)}
                            placeholder={t.notes.placeholder}
                            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-soft">
                              <input
                                type="checkbox"
                                checked={noteInternal}
                                onChange={(e) => setNoteInternal(e.target.checked)}
                              />
                              <Lock aria-hidden className="size-3.5 text-vip-gold-ink" />
                              {t.notes.internalToggle}
                            </label>
                            <GlassButton
                              type="submit"
                              variant="primary"
                              size="sm"
                              disabled={!noteContent.trim() || noteMutation.isPending}
                            >
                              <MessageSquarePlus aria-hidden className="size-4" />
                              {t.notes.addButton}
                            </GlassButton>
                          </div>
                        </form>
                      )}
                      {data.notes.length === 0 ? (
                        <p className="text-xs text-ink-soft">{t.notes.empty}</p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {data.notes.map((n) => (
                            <li
                              key={n.id}
                              className={cn(
                                'rounded-panel border p-3 text-sm',
                                n.isInternal ? 'border-vip-gold/50 bg-vip-gold-bg/50' : 'border-hairline bg-canvas',
                              )}
                            >
                              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold">{n.authorDisplayName}</span>
                                <div className="flex items-center gap-2">
                                  <StatusPill tone={n.isInternal ? 'gold' : 'neutral'}>
                                    {n.isInternal ? t.notes.internalBadge : t.notes.sharedBadge}
                                  </StatusPill>
                                  <span className="text-xs text-ink-soft">{formatAgo(n.createdAtUtc, locale)}</span>
                                </div>
                              </div>
                              <p className="wrap-anywhere text-ink">{n.content}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="flex flex-col gap-2 border-t border-hairline pt-4">
                      <h3 className="text-sm font-extrabold">{t.timeline.title}</h3>
                      <ol className="divide-y divide-hairline">
                        {data.history.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                            <span>
                              <strong className="text-emerald-deep">{item.actorDisplayName}</strong> — {item.summary}
                            </span>
                            <span className="text-ink-soft">{formatDate(item.occurredAtUtc, locale)}</span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  </>
                );
              }}
            </QueryView>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

function DealRow({
  deal,
  active,
  onSelect,
}: {
  deal: DealSummary;
  active: boolean;
  onSelect: () => void;
}) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          'flex w-full cursor-pointer flex-col gap-1 rounded-panel px-3 py-3 text-start transition-colors hover:bg-mint-tint/30',
          active && 'bg-mint-tint/50',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold text-emerald-deep">{deal.dealReference}</span>
          <StatusPill tone={dealStatusTone(deal.status)}>{t.dealStatuses[deal.status]}</StatusPill>
        </div>
        <p className="font-bold text-ink">{deal.customerFullName}</p>
        <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
          <span className="truncate">
            {deal.projectName}
            {deal.unitCode ? ` · ${deal.unitCode}` : ''}
          </span>
          <span className="font-bold text-emerald-deep tabular-nums">
            {formatCurrency(deal.dealValue, deal.currencyCode, locale)}
          </span>
        </div>
      </button>
    </li>
  );
}

function MetaField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold text-ink wrap-anywhere">{value}</dd>
    </div>
  );
}
