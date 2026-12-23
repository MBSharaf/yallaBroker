import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  companyControl,
  crmApi,
  DealStatus,
  errorMessage,
  formatAgo,
  formatCurrency,
  formatDate,
  LeadReviewDecision,
  LeadStatus,
  type LeadStatusValue,
  type LeadSummary,
} from '@yallabroker/core';
import { activityText, crmCopy } from '@yallabroker/core/copy';
import {
  Avatar,
  cn,
  GlassButton,
  GlassCard,
  Modal,
  Notice,
  StatusPill,
  useLocale,
  useToast,
} from '@yallabroker/ui';
import {
  ArrowRightCircle,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquarePlus,
  Search,
  Trash2,
  UserCheck,
  XCircle,
} from '@yallabroker/ui/icons';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ClientRulesButton } from '../control/ClientRulesButton';
import { ClientTiming } from '../control/ClientTiming';
import { ExcelButton } from '../control/ExcelButton';
import { LeadFollowUps, MyFollowUps } from '../control/FollowUps';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { membersQuery } from '../team/queries';
import { leadStatusTone } from './crmStyles';
import { CRM_KEY, crmLeadDetailQuery, crmLeadsQuery } from './queries';
import { revealDetail } from '../session/revealDetail';

export function CrmLeadsPage() {
  const { leadId: routeLeadId } = useParams();
  const navigate = useNavigate();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const { can } = usePermissions();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(routeLeadId ?? null);

  const [decisionPrompt, setDecisionPrompt] = useState<'reject' | 'update' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [convertOpen, setConvertOpen] = useState(false);
  const [dealValue, setDealValue] = useState('');
  const [commissionNote, setCommissionNote] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteInternal, setNoteInternal] = useState(false);

  const list = useQuery(
    crmLeadsQuery({
      search: search.trim() || undefined,
      status: statusFilter ? (Number(statusFilter) as LeadStatusValue) : undefined,
    }),
  );

  const activeLeadId = selectedId ?? list.data?.items[0]?.id ?? null;
  const detail = useQuery({
    ...crmLeadDetailQuery(activeLeadId ?? ''),
    enabled: activeLeadId !== null,
  });

  const teamMembers = useQuery({
    ...membersQuery(''),
    enabled: can('leads.assign') && can('team.view'),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: CRM_KEY });
    void queryClient.invalidateQueries({ queryKey: ['catalog', 'overview'] });
  };

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: number; reason?: string }) =>
      crmApi.reviewLead(id, { decision: decision as typeof LeadReviewDecision[keyof typeof LeadReviewDecision], reasonOrMessage: reason }),
    onSuccess: () => {
      setDecisionPrompt(null);
      setDecisionReason('');
      invalidateAll();
      toast(locale === 'ar' ? 'تم تحديث حالة العميل.' : 'Lead status updated.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, employeeUserId }: { id: string; employeeUserId: string }) =>
      crmApi.assignLead(id, employeeUserId),
    onSuccess: () => {
      invalidateAll();
      toast(locale === 'ar' ? 'تم تعيين الموظف المسؤول.' : 'Assigned officer updated.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const noteMutation = useMutation({
    mutationFn: ({ id, content, isInternal }: { id: string; content: string; isInternal: boolean }) =>
      crmApi.addLeadNote(id, { content, isInternal }),
    onSuccess: () => {
      setNoteContent('');
      setNoteInternal(false);
      invalidateAll();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => crmApi.archiveLead(id),
    onSuccess: () => {
      setSelectedId(null);
      invalidateAll();
      toast(locale === 'ar' ? 'تمت أرشفة العميل.' : 'Lead archived.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const convertMutation = useMutation({
    mutationFn: ({ id, value, note }: { id: string; value: number; note: string }) =>
      crmApi.convertLeadToDeal(id, {
        dealValue: value,
        currencyCode: 'EGP',
        initialStatus: DealStatus.Accepted,
        disclosedCommissionNote: note.trim() || null,
      }),
    onSuccess: (deal) => {
      setConvertOpen(false);
      setDealValue('');
      setCommissionNote('');
      invalidateAll();
      toast(
        locale === 'ar'
          ? `تم تحويل العميل إلى صفقة (${deal.summary.dealReference}).`
          : `Converted to deal ${deal.summary.dealReference}.`,
        'success',
      );
      void navigate(`/portal/crm/deals/${deal.summary.id}`);
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const handleNoteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeLeadId || !noteContent.trim()) return;
    noteMutation.mutate({ id: activeLeadId, content: noteContent.trim(), isInternal: noteInternal });
  };

  return (
    <div className="flex flex-col gap-6">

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
          {Object.values(LeadStatus).map((st) => (
            <option key={st} value={st}>
              {t.leadStatuses[st]}
            </option>
          ))}
        </select>
        {can('leads.rules.manage') && <ClientRulesButton />}
        {can('reports.export') && <ExcelButton name="clients" load={companyControl.clientsFile} />}
      </GlassCard>

      <MyFollowUps linkTo={(leadId) => `/portal/crm/leads/${leadId}`} />

      <div className="s-row s-g53">
        <GlassCard className="self-start p-3!">
          <QueryView query={list}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="py-10 text-center text-sm text-ink-soft">{t.developerCrm.emptyLeads}</p>
              ) : (
                <ul className="s-list">
                  {page.items.map((lead) => (
                    <LeadRow
                      key={lead.id}
                      lead={lead}
                      active={lead.id === activeLeadId}
                      onSelect={() => {
                        setSelectedId(lead.id);
                        revealDetail();
                      }}
                    />
                  ))}
                </ul>
              )
            }
          </QueryView>
        </GlassCard>

        <GlassCard id="detail" className="flex scroll-mt-20 flex-col gap-4">
          {!activeLeadId ? (
            <p className="py-12 text-center text-sm text-ink-soft">{t.developerCrm.selectLeadHint}</p>
          ) : (
            <QueryView query={detail}>
              {(data) => {
                const { summary } = data;
                const canConvert =
                  can('deals.create') &&
                  summary.status !== LeadStatus.Converted &&
                  summary.status !== LeadStatus.Rejected &&
                  summary.status !== LeadStatus.Archived;
                return (
                  <>
                    <div className="s-hd mb-0">
                      <div>
                        <h2 className="s-h2 text-xl"><bdi>{summary.customerFullName}</bdi></h2>
                        <p className="s-sub" dir="ltr">
                          {summary.customerPhone}
                          {summary.customerEmail ? ` · ${summary.customerEmail}` : ''}
                        </p>
                      </div>
                      <StatusPill tone={leadStatusTone(summary.status)}>{t.leadStatuses[summary.status]}</StatusPill>
                    </div>
                    <div className="s-receipt">
                      <span className="block">{t.receipt.fixedTime}</span>
                      <b>{formatDate(summary.submittedAtUtc, locale)}</b>
                      <bdi dir="ltr">{summary.referenceCode}</bdi>
                    </div>
                    <ClientTiming lead={summary} isDeveloper />

                    <dl className="grid grid-cols-2 gap-3 rounded-panel bg-surface-muted p-3.5 text-sm sm:grid-cols-3">
                      <MetaField label={t.fields.brokerage} value={summary.brokerageName} />
                      <MetaField label={t.fields.broker} value={summary.brokerDisplayName} />
                      <MetaField label={t.fields.project} value={summary.projectName} />
                      <MetaField label={t.fields.unit} value={summary.unitCode ?? '—'} />
                      <MetaField
                        label={t.fields.budget}
                        value={
                          summary.customerBudget
                            ? formatCurrency(summary.customerBudget, summary.currencyCode, locale)
                            : '—'
                        }
                      />
                      <MetaField
                        label={t.fields.assigned}
                        value={summary.assignedEmployeeDisplayName ?? t.fields.unassigned}
                      />
                    </dl>

                    {summary.rejectionReason && (
                      <Notice tone="danger">
                        {t.pipeline.rejectionBanner} {summary.rejectionReason}
                      </Notice>
                    )}
                    {summary.updateRequestMessage && (
                      <Notice tone="gold">
                        {t.pipeline.updateRequestedBanner} {summary.updateRequestMessage}
                      </Notice>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {can('leads.approve') && summary.status !== LeadStatus.Accepted && summary.status !== LeadStatus.Converted && (
                        <GlassButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={reviewMutation.isPending}
                          onClick={() =>
                            reviewMutation.mutate({ id: summary.id, decision: LeadReviewDecision.Accept })
                          }
                        >
                          <CheckCircle2 aria-hidden className="size-4" />
                          {t.developerCrm.actions.accept}
                        </GlassButton>
                      )}
                      {can('leads.edit') && summary.status === LeadStatus.Pending && (
                        <GlassButton
                          type="button"
                          variant="glass"
                          size="sm"
                          disabled={reviewMutation.isPending}
                          onClick={() =>
                            reviewMutation.mutate({ id: summary.id, decision: LeadReviewDecision.UnderReview })
                          }
                        >
                          <Clock aria-hidden className="size-4" />
                          {t.developerCrm.actions.underReview}
                        </GlassButton>
                      )}
                      {can('leads.edit') && summary.status !== LeadStatus.Converted && (
                        <GlassButton
                          type="button"
                          variant="glass"
                          size="sm"
                          onClick={() => {
                            setDecisionPrompt('update');
                            setDecisionReason('');
                          }}
                        >
                          {t.developerCrm.actions.requestUpdate}
                        </GlassButton>
                      )}
                      {can('leads.reject') && summary.status !== LeadStatus.Rejected && summary.status !== LeadStatus.Converted && (
                        <GlassButton
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setDecisionPrompt('reject');
                            setDecisionReason('');
                          }}
                        >
                          <XCircle aria-hidden className="size-4" />
                          {t.developerCrm.actions.reject}
                        </GlassButton>
                      )}
                      {canConvert && (
                        <GlassButton
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setDealValue(summary.customerBudget ? String(summary.customerBudget) : '');
                            setConvertOpen(true);
                          }}
                        >
                          <ArrowRightCircle aria-hidden className="size-4" />
                          {t.developerCrm.actions.convertToDeal}
                        </GlassButton>
                      )}
                      {can('leads.delete') && summary.status !== LeadStatus.Archived && (
                        <GlassButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={archiveMutation.isPending}
                          onClick={() => archiveMutation.mutate(summary.id)}
                        >
                          <Trash2 aria-hidden className="size-4" />
                          {t.developerCrm.actions.archive}
                        </GlassButton>
                      )}
                    </div>

                    {decisionPrompt && (
                      <div className="flex flex-col gap-2 rounded-panel border border-hairline bg-canvas p-4">
                        <textarea
                          rows={2}
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder={t.developerCrm.actions.reasonPlaceholder}
                          className="rounded-panel border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                        />
                        <div className="flex justify-end gap-2">
                          <GlassButton type="button" variant="ghost" size="sm" onClick={() => setDecisionPrompt(null)}>
                            {t.registerForm.cancel}
                          </GlassButton>
                          <GlassButton
                            type="button"
                            variant={decisionPrompt === 'reject' ? 'danger' : 'primary'}
                            size="sm"
                            disabled={!decisionReason.trim() || reviewMutation.isPending}
                            onClick={() =>
                              reviewMutation.mutate({
                                id: summary.id,
                                decision:
                                  decisionPrompt === 'reject'
                                    ? LeadReviewDecision.Reject
                                    : LeadReviewDecision.RequestUpdate,
                                reason: decisionReason.trim(),
                              })
                            }
                          >
                            {decisionPrompt === 'reject'
                              ? t.developerCrm.actions.reject
                              : t.developerCrm.actions.requestUpdate}
                          </GlassButton>
                        </div>
                      </div>
                    )}

                    {can('leads.assign') && teamMembers.data && teamMembers.data.length > 0 && (
                      <div className="flex flex-wrap items-end gap-2 rounded-panel border border-hairline bg-canvas p-3">
                        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs font-semibold text-ink-soft">
                          <span className="inline-flex items-center gap-1">
                            <UserCheck aria-hidden className="size-3.5" />
                            {t.developerCrm.actions.assignEmployee}
                          </span>
                          <select
                            value={assigneeId}
                            onChange={(e) => setAssigneeId(e.target.value)}
                            className="rounded-panel border border-hairline bg-surface px-3 py-1.5 text-sm text-ink"
                          >
                            <option value="">{t.developerCrm.actions.assignPlaceholder}</option>
                            {teamMembers.data.map((m) => (
                              <option key={m.userId} value={m.userId}>
                                {m.fullName}
                              </option>
                            ))}
                          </select>
                        </label>
                        <GlassButton
                          type="button"
                          variant="glass"
                          size="sm"
                          disabled={!assigneeId || assignMutation.isPending}
                          onClick={() => assignMutation.mutate({ id: summary.id, employeeUserId: assigneeId })}
                        >
                          {t.developerCrm.actions.assignSave}
                        </GlassButton>
                      </div>
                    )}

                    <LeadFollowUps key={summary.id} leadId={summary.id} />

                    <section className="flex flex-col gap-3">
                      <h3 className="text-sm font-semibold">{t.notes.title}</h3>
                      {can('leads.edit') && (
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
                                n.isInternal
                                  ? 'border-vip-gold/50 bg-vip-gold-bg/50'
                                  : 'border-hairline bg-canvas',
                              )}
                            >
                              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold">{n.authorDisplayName}</span>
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
                      <h3 className="text-sm font-semibold">{t.timeline.title}</h3>
                      <ol className="divide-y divide-hairline">
                        {data.history.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                            <span>
                              <strong className="text-emerald-deep">{item.actorDisplayName}</strong> — {activityText(item.summary, locale)}
                            </span>
                            <span className="text-ink-soft">{formatDate(item.occurredAtUtc, locale)}</span>
                          </li>
                        ))}
                      </ol>
                    </section>

                    <Modal
                      open={convertOpen}
                      onClose={() => setConvertOpen(false)}
                      title={t.developerCrm.actions.convertToDeal}
                      closeLabel={t.registerForm.cancel}
                    >
                      <form
                        className="flex flex-col gap-4"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = Number(dealValue);
                          if (!Number.isFinite(val) || val < 0) return;
                          convertMutation.mutate({ id: summary.id, value: val, note: commissionNote });
                        }}
                      >
                        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                          <span>{t.developerCrm.actions.dealValueLabel} (EGP)</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            required
                            value={dealValue}
                            onChange={(e) => setDealValue(e.target.value)}
                            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                          <span>{t.developerCrm.actions.commissionNoteLabel}</span>
                          <input
                            type="text"
                            value={commissionNote}
                            onChange={(e) => setCommissionNote(e.target.value)}
                            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                          />
                        </label>
                        <div className="flex justify-end gap-2">
                          <GlassButton type="button" variant="ghost" onClick={() => setConvertOpen(false)}>
                            {t.registerForm.cancel}
                          </GlassButton>
                          <GlassButton type="submit" variant="primary" disabled={convertMutation.isPending}>
                            {t.developerCrm.actions.confirmConvert}
                          </GlassButton>
                        </div>
                      </form>
                    </Modal>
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

function LeadRow({ lead, active, onSelect }: { lead: LeadSummary; active: boolean; onSelect: () => void }) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  return (
    <li className="s-list">
      <button type="button" aria-current={active ? 'true' : undefined} onClick={onSelect}>
        <Avatar name={lead.customerFullName} />
        <span className="min-w-0 flex-1 font-medium">
          <bdi className="block truncate">{lead.customerFullName}</bdi>
          <small className="truncate">
            <bdi>{lead.unitCode ?? lead.projectName}</bdi> · <bdi>{lead.brokerageName}</bdi>
          </small>
          <small>{formatAgo(lead.submittedAtUtc, locale)}</small>
        </span>
        <StatusPill tone={leadStatusTone(lead.status)}>{t.leadStatuses[lead.status]}</StatusPill>
      </button>
    </li>
  );
}

function MetaField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold text-ink wrap-anywhere">{value}</dd>
    </div>
  );
}
