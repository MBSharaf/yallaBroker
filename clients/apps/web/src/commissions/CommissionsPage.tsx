import { Tabs } from '@base-ui/react/tabs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CommissionCalculationType,
  CommissionPaymentMethod,
  CommissionRuleScope,
  commissionsApi,
  CommissionStatus,
  CompanyType,
  errorMessage,
  formatCurrency,
  formatDate,
  formatMoney,
  type CommissionCalculationPreview,
  type CommissionCalculationTypeValue,
  type CommissionPaymentMethodValue,
  type CommissionRecordSummary,
  type CommissionRuleScopeValue,
  type CommissionStatusValue,
} from '@yallabroker/core';
import { commissionsCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  buttonClass,
  cn,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  Modal,
  Notice,
  SegmentedTabs,
  StatusPill,
  useLocale,
  useToast,
} from '@yallabroker/ui';
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Coins,
  Download,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { crmDealsQuery } from '../crm/queries';
import { projectsQuery } from '../developer/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { commissionStatusTone } from './commissionStyles';
import {
  commissionPlanDetailQuery,
  commissionPlansQuery,
  commissionRecordDetailQuery,
  COMMISSIONS_KEY,
  commissionsRecordsQuery,
  commissionsSummaryQuery,
} from './queries';

export function CommissionsPage() {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const user = useUser();
  const { can } = usePermissions();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const isDeveloper = user.companyType === CompanyType.Developer;
  const [tab, setTab] = useState<'records' | 'plans'>('records');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(searchParams.get('recordId'));
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);

  // Modals state
  const [createRecOpen, setCreateRecOpen] = useState(false);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [createRuleOpen, setCreateRuleOpen] = useState(false);

  const summary = useQuery(commissionsSummaryQuery);
  const records = useQuery(
    commissionsRecordsQuery({
      search: search.trim() || undefined,
      status: statusFilter ? (Number(statusFilter) as CommissionStatusValue) : undefined,
    }),
  );

  const activeRecordId = selectedRecordId ?? records.data?.items[0]?.id ?? null;
  const recordDetail = useQuery({
    ...commissionRecordDetailQuery(activeRecordId ?? ''),
    enabled: tab === 'records' && activeRecordId !== null,
  });

  const plans = useQuery({
    ...commissionPlansQuery,
    enabled: isDeveloper && tab === 'plans',
  });
  const activePlanId = selectedPlanId ?? plans.data?.[0]?.id ?? null;
  const planDetail = useQuery({
    ...commissionPlanDetailQuery(activePlanId ?? ''),
    enabled: isDeveloper && tab === 'plans' && activePlanId !== null,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: COMMISSIONS_KEY });

  // Status transition mutation
  const [cancelReason, setCancelReason] = useState('');
  const statusMutation = useMutation({
    mutationFn: ({ id, target, reason, rowVersion }: { id: string; target: CommissionStatusValue; reason?: string; rowVersion: string }) =>
      commissionsApi.transitionStatus(id, { targetStatus: target, reason: reason?.trim() || null, rowVersion }),
    onSuccess: (updated) => {
      setCancelOpen(false);
      setCancelReason('');
      toast(
        locale === 'ar'
          ? `تم تحديث حالة العمولة إلى: ${t.statuses[updated.status]}`
          : `Commission updated to: ${t.statuses[updated.status]}`,
        'success',
      );
      // Still pending until the page has the new version, or the next step would be refused as a conflict.
      return invalidate();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  // Record payout modal state
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<CommissionPaymentMethodValue>(CommissionPaymentMethod.BankTransfer);
  const [payRef, setPayRef] = useState('');
  const [paySharedNote, setPaySharedNote] = useState('');
  const [payInternalNote, setPayInternalNote] = useState('');

  const payoutMutation = useMutation({
    mutationFn: ({ id, rowVersion }: { id: string; rowVersion: string }) =>
      commissionsApi.recordPayment(id, {
        amount: Number(payAmount),
        paymentMethod: payMethod,
        referenceNumber: payRef.trim(),
        sharedNote: paySharedNote.trim() || null,
        internalFinanceNote: payInternalNote.trim() || null,
        rowVersion,
      }),
    onSuccess: () => {
      setPayoutOpen(false);
      setPayAmount('');
      setPayRef('');
      setPaySharedNote('');
      setPayInternalNote('');
      toast(locale === 'ar' ? 'تم تسجيل دفعة العمولة بنجاح.' : 'Commission payout recorded.', 'success');
      return invalidate();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const deletePlanMutation = useMutation({
    mutationFn: (id: string) => commissionsApi.deletePlan(id),
    onSuccess: () => {
      setSelectedPlanId(null);
      void invalidate();
      toast(locale === 'ar' ? 'تم حذف الخطة.' : 'Commission plan deleted.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (id: string) => commissionsApi.deleteRule(id),
    onSuccess: () => {
      void invalidate();
      toast(locale === 'ar' ? 'تم حذف القاعدة.' : 'Commission rule deleted.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  return (
    <div className="flex flex-col gap-6">
      <Notice tone="gold">{isDeveloper ? t.sovereigntyBanner : t.brokerageBanner}</Notice>

      <QueryView query={summary}>
        {(kpis) => (
          <EmeraldHeroCard className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold sm:text-3xl">
                  {isDeveloper
                    ? locale === 'ar'
                      ? 'إدارة العمولات والدفعات'
                      : 'Commissions & Payouts'
                    : locale === 'ar'
                      ? 'مستحقاتي والعمولات المعلنة'
                      : 'My Disclosed Commissions'}
                </h2>
                <p className="mt-1 text-sm text-mint-tint">
                  {isDeveloper ? t.sovereigntyBanner : t.brokerageBanner}
                </p>
              </div>

              {isDeveloper && (
                <div className="flex flex-wrap gap-2">
                  {can('commissions.records.create') && (
                    <GlassButton type="button" variant="glass" size="sm" onClick={() => setCreateRecOpen(true)}>
                      <Plus aria-hidden className="size-4" />
                      {t.actions.newRecord}
                    </GlassButton>
                  )}
                  {can('commissions.plans.manage') && (
                    <GlassButton type="button" variant="glass" size="sm" onClick={() => setCreatePlanOpen(true)}>
                      <Calculator aria-hidden className="size-4" />
                      {t.actions.newPlan}
                    </GlassButton>
                  )}
                  {can('commissions.export') && (
                    <a
                      href={commissionsApi.exportCsvUrl({
                        search: search.trim() || undefined,
                        status: statusFilter ? (Number(statusFilter) as CommissionStatusValue) : undefined,
                      })}
                      className={buttonClass({ variant: 'glass', size: 'sm' })}
                    >
                      <Download aria-hidden className="size-4" />
                      {t.actions.exportCsv}
                    </a>
                  )}
                </div>
              )}
            </div>

            <BentoGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
              <HeroKpi icon={Coins} label={t.kpis.totalCommission} value={formatMoney(kpis.totalCommissionAmount, locale, true)} />
              <HeroKpi icon={Banknote} label={t.kpis.totalPaid} value={formatMoney(kpis.totalPaidAmount, locale, true)} />
              <HeroKpi icon={Wallet} label={t.kpis.totalRemaining} value={formatMoney(kpis.totalRemainingAmount, locale, true)} />
              <HeroKpi icon={CheckCircle2} label={t.kpis.approvedOrActive} value={String(kpis.approvedCount + kpis.partiallyPaidCount)} />
              <HeroKpi icon={CheckCircle2} label={t.kpis.paidCount} value={String(kpis.paidCount)} />
              <HeroKpi icon={Calculator} label={t.kpis.pendingOrEligible} value={String(kpis.pendingCount + kpis.eligibleCount)} />
            </BentoGrid>
          </EmeraldHeroCard>
        )}
      </QueryView>

      <GlassCard className="flex flex-wrap items-center justify-between gap-3">
        {isDeveloper ? (
          <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'records' | 'plans')}>
            <SegmentedTabs
              label={t.tabs.records}
              options={[
                { value: 'records', label: t.tabs.records },
                { value: 'plans', label: t.tabs.plans },
              ]}
            />
          </Tabs.Root>
        ) : (
          <h3 className="text-base font-extrabold">{t.tabs.records}</h3>
        )}

        {tab === 'records' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-52">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={locale === 'ar' ? 'ابحث بالمرجع، الصفقة، المشروع…' : 'Search ref, deal, project…'}
                className="w-full rounded-panel border border-hairline bg-canvas py-2 ps-9 pe-3 text-sm text-ink"
              />
            </div>
            <select
              aria-label={locale === 'ar' ? 'الحالة' : 'Status'}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            >
              <option value="">{locale === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
              {Object.values(CommissionStatus).map((st) => (
                <option key={st} value={st}>
                  {t.statuses[st]}
                </option>
              ))}
            </select>
          </div>
        )}
      </GlassCard>

      {tab === 'records' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <GlassCard className="flex flex-col gap-2 lg:col-span-5">
            <QueryView query={records}>
              {(page) =>
                page.items.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-soft">{t.sections.emptyRecords}</p>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {page.items.map((rec) => (
                      <RecordRow
                        key={rec.id}
                        record={rec}
                        isDeveloper={isDeveloper}
                        active={rec.id === activeRecordId}
                        onSelect={() => setSelectedRecordId(rec.id)}
                      />
                    ))}
                  </ul>
                )
              }
            </QueryView>
          </GlassCard>

          <GlassCard className="flex flex-col gap-5 lg:col-span-7">
            {!activeRecordId ? (
              <p className="py-12 text-center text-sm text-ink-soft">{t.sections.selectRecordHint}</p>
            ) : (
              <QueryView query={recordDetail}>
                {(detail) => {
                  const s = detail.summary;
                  const canPay =
                    isDeveloper &&
                    can('commissions.payments.manage') &&
                    (s.status === CommissionStatus.Approved || s.status === CommissionStatus.PartiallyPaid);
                  return (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                        <div>
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-emerald-deep">{s.referenceCode}</span>
                            <StatusPill tone={commissionStatusTone(s.status)}>{t.statuses[s.status]}</StatusPill>
                            {isDeveloper && (
                              <StatusPill tone={s.isDisclosedToBrokerage ? 'neutral' : 'gold'}>
                                {s.isDisclosedToBrokerage ? t.fields.disclosedBadge : t.fields.undisclosedBadge}
                              </StatusPill>
                            )}
                          </div>
                          <h3 className="text-xl font-extrabold">
                            {s.dealReference} · {s.projectName}
                            {s.unitCode ? ` (${s.unitCode})` : ''}
                          </h3>
                          <p className="text-xs text-ink-soft">
                            {isDeveloper
                              ? `${s.brokerageName} · ${s.brokerDisplayName}`
                              : s.developerName}
                          </p>
                        </div>
                        <span className="text-xs text-ink-soft">{formatDate(s.createdAtUtc, locale)}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 rounded-panel border border-emerald-deep/20 bg-mint-tint/30 p-4 text-sm sm:grid-cols-4">
                        <MoneyCell label={t.fields.dealValue} value={formatCurrency(s.dealValue, s.currencyCode, locale)} />
                        <MoneyCell label={t.fields.totalAmount} value={formatCurrency(s.totalCommissionAmount, s.currencyCode, locale)} strong />
                        <MoneyCell label={t.fields.paidAmount} value={formatCurrency(s.paidAmount, s.currencyCode, locale)} />
                        <MoneyCell label={t.fields.remainingAmount} value={formatCurrency(s.remainingAmount, s.currencyCode, locale)} strong />
                      </div>

                      <dl className="grid grid-cols-2 gap-3 rounded-panel border border-hairline bg-canvas p-4 text-sm sm:grid-cols-3">
                        <MetaCell label={t.fields.baseAmount} value={formatCurrency(s.baseCommissionAmount, s.currencyCode, locale)} />
                        <MetaCell label={t.fields.bonusAmount} value={formatCurrency(s.bonusAmount, s.currencyCode, locale)} />
                        <MetaCell label={t.fields.rate} value={s.appliedRatePercent ? `${s.appliedRatePercent}%` : t.calcTypes[s.calculationType] ?? '—'} />
                        <MetaCell label={t.fields.ruleApplied} value={s.appliedRuleSummary ?? '—'} />
                        {s.eligibilityNotes && <MetaCell label={t.fields.eligibilityNotes} value={s.eligibilityNotes} />}
                      </dl>

                      {isDeveloper && s.internalFinanceNotes && (
                        <div className="rounded-panel border border-vip-gold/50 bg-vip-gold-bg/50 p-3 text-sm">
                          <div className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-vip-gold-ink">
                            <Lock aria-hidden className="size-3.5" />
                            {t.fields.internalFinanceNotes}
                          </div>
                          <p className="wrap-anywhere text-ink">{s.internalFinanceNotes}</p>
                        </div>
                      )}

                      {s.cancellationReason && (
                        <Notice tone="danger">
                          {t.statuses[CommissionStatus.Cancelled]}: {s.cancellationReason}
                        </Notice>
                      )}

                      {isDeveloper && s.status !== CommissionStatus.Paid && s.status !== CommissionStatus.Cancelled && (
                        <div className="flex flex-wrap gap-2">
                          {s.status === CommissionStatus.Pending && can('commissions.records.create') && (
                            <GlassButton
                              type="button"
                              variant="glass"
                              size="sm"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({ id: s.id, target: CommissionStatus.Eligible, rowVersion: s.rowVersion })
                              }
                            >
                              {t.actions.markEligible}
                            </GlassButton>
                          )}
                          {(s.status === CommissionStatus.Pending || s.status === CommissionStatus.Eligible) &&
                            can('commissions.approve') && (
                              <GlassButton
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={statusMutation.isPending}
                                onClick={() =>
                                  statusMutation.mutate({ id: s.id, target: CommissionStatus.Approved, rowVersion: s.rowVersion })
                                }
                              >
                                <CheckCircle2 aria-hidden className="size-4" />
                                {t.actions.approve}
                              </GlassButton>
                            )}
                          {canPay && (
                            <GlassButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setPayAmount(String(s.remainingAmount));
                                setPayoutOpen(true);
                              }}
                            >
                              <Banknote aria-hidden className="size-4" />
                              {t.actions.recordPayment}
                            </GlassButton>
                          )}
                          {s.paidAmount === 0 && can('commissions.records.create') && (
                            <GlassButton
                              type="button"
                              variant="danger"
                              size="sm"
                              onClick={() => setCancelOpen(true)}
                            >
                              <XCircle aria-hidden className="size-4" />
                              {t.actions.cancelCommission}
                            </GlassButton>
                          )}
                        </div>
                      )}

                      <section className="flex flex-col gap-2">
                        <h4 className="text-sm font-extrabold">{t.sections.payments}</h4>
                        {detail.payments.length === 0 ? (
                          <p className="text-xs text-ink-soft">{t.sections.emptyPayments}</p>
                        ) : (
                          <ul className="divide-y divide-hairline rounded-panel border border-hairline bg-canvas px-3">
                            {detail.payments.map((p) => (
                              <li key={p.id} className="flex flex-col gap-1 py-2.5 text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-extrabold text-emerald-deep tabular-nums">
                                    {formatCurrency(p.amount, p.currencyCode, locale)}
                                  </span>
                                  <div className="flex items-center gap-2 text-xs text-ink-soft">
                                    <StatusPill>{t.paymentMethods[p.paymentMethod]}</StatusPill>
                                    <span className="font-mono">{p.referenceNumber}</span>
                                    <span>{formatDate(p.paidAtUtc, locale)}</span>
                                  </div>
                                </div>
                                {p.sharedNote && <p className="text-xs text-ink">{p.sharedNote}</p>}
                                {isDeveloper && p.internalFinanceNote && (
                                  <p className="text-xs font-semibold text-vip-gold-ink">
                                    🔒 {p.internalFinanceNote}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      <section className="flex flex-col gap-2 border-t border-hairline pt-4">
                        <h4 className="text-sm font-extrabold">{t.sections.history}</h4>
                        <ol className="divide-y divide-hairline">
                          {detail.history.map((h) => (
                            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                              <span>
                                <strong className="text-emerald-deep">{h.actorDisplayName}</strong> — {h.summary}
                              </span>
                              <span className="text-ink-soft">{formatDate(h.occurredAtUtc, locale)}</span>
                            </li>
                          ))}
                        </ol>
                      </section>

                      {/* Record Payout Modal */}
                      <Modal
                        open={payoutOpen}
                        onClose={() => setPayoutOpen(false)}
                        title={t.actions.recordPayment}
                        closeLabel={t.actions.cancel}
                      >
                        <form
                          className="flex flex-col gap-3"
                          onSubmit={(e: FormEvent) => {
                            e.preventDefault();
                            payoutMutation.mutate({ id: s.id, rowVersion: s.rowVersion });
                          }}
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                              <span>{t.fields.paymentAmount} ({s.currencyCode}) *</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={s.remainingAmount}
                                required
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                              />
                            </label>
                            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                              <span>{t.fields.paymentMethod}</span>
                              <select
                                value={payMethod}
                                onChange={(e) => setPayMethod(Number(e.target.value) as CommissionPaymentMethodValue)}
                                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                              >
                                {Object.values(CommissionPaymentMethod).map((m) => (
                                  <option key={m} value={m}>
                                    {t.paymentMethods[m]}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                            <span>{t.fields.paymentRef} *</span>
                            <input
                              type="text"
                              required
                              value={payRef}
                              onChange={(e) => setPayRef(e.target.value)}
                              placeholder="WIRE-2026-001"
                              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                            <span>{t.fields.sharedNote}</span>
                            <input
                              type="text"
                              value={paySharedNote}
                              onChange={(e) => setPaySharedNote(e.target.value)}
                              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
                            <span>{t.fields.internalNote}</span>
                            <input
                              type="text"
                              value={payInternalNote}
                              onChange={(e) => setPayInternalNote(e.target.value)}
                              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                            />
                          </label>
                          <div className="flex justify-end gap-2 pt-2">
                            <GlassButton type="button" variant="ghost" onClick={() => setPayoutOpen(false)}>
                              {t.actions.cancel}
                            </GlassButton>
                            <GlassButton type="submit" variant="primary" disabled={payoutMutation.isPending}>
                              {t.actions.submitPayment}
                            </GlassButton>
                          </div>
                        </form>
                      </Modal>

                      {/* Cancel Commission Modal */}
                      <Modal
                        open={cancelOpen}
                        onClose={() => setCancelOpen(false)}
                        title={t.actions.cancelCommission}
                        closeLabel={t.actions.cancel}
                      >
                        <form
                          className="flex flex-col gap-3"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!cancelReason.trim()) return;
                            statusMutation.mutate({
                              id: s.id,
                              target: CommissionStatus.Cancelled,
                              reason: cancelReason,
                              rowVersion: s.rowVersion,
                            });
                          }}
                        >
                          <textarea
                            required
                            rows={2}
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder={t.fields.cancelReason}
                            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                          />
                          <div className="flex justify-end gap-2">
                            <GlassButton type="button" variant="ghost" onClick={() => setCancelOpen(false)}>
                              {t.actions.cancel}
                            </GlassButton>
                            <GlassButton type="submit" variant="danger" disabled={statusMutation.isPending}>
                              {t.actions.cancelCommission}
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
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <GlassCard className="flex flex-col gap-3 lg:col-span-5">
            <QueryView query={plans}>
              {(items) =>
                items.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-soft">{t.sections.emptyPlans}</p>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {items.map((plan) => (
                      <li key={plan.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedPlanId(plan.id)}
                          className={cn(
                            'flex w-full cursor-pointer flex-col gap-1 rounded-panel px-3 py-3 text-start transition-colors hover:bg-mint-tint/30',
                            plan.id === activePlanId && 'bg-mint-tint/50',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-ink">{plan.name}</span>
                            <StatusPill tone={plan.isActive ? 'success' : 'neutral'}>
                              {plan.rulesCount} {locale === 'ar' ? 'قاعدة' : 'rules'}
                            </StatusPill>
                          </div>
                          <span className="text-xs text-ink-soft">
                            {plan.projectName ?? (locale === 'ar' ? 'كل المشروعات' : 'All Projects')} · {plan.currencyCode}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              }
            </QueryView>
          </GlassCard>

          <GlassCard className="flex flex-col gap-4 lg:col-span-7">
            {!activePlanId ? (
              <p className="py-10 text-center text-sm text-ink-soft">{t.sections.emptyPlans}</p>
            ) : (
              <QueryView query={planDetail}>
                {(pd) => (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                      <div>
                        <h3 className="text-xl font-extrabold">{pd.plan.name}</h3>
                        {pd.plan.description && <p className="text-sm text-ink-soft">{pd.plan.description}</p>}
                        {pd.plan.eligibilityTerms && (
                          <p className="mt-1 text-xs font-semibold text-emerald-deep">
                            {t.fields.planTerms}: {pd.plan.eligibilityTerms}
                          </p>
                        )}
                      </div>
                      {can('commissions.plans.manage') && (
                        <div className="flex gap-2">
                          <GlassButton type="button" variant="primary" size="sm" onClick={() => setCreateRuleOpen(true)}>
                            <Plus aria-hidden className="size-4" />
                            {t.actions.addRule}
                          </GlassButton>
                          <GlassButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => deletePlanMutation.mutate(pd.plan.id)}
                          >
                            <Trash2 aria-hidden className="size-4" />
                          </GlassButton>
                        </div>
                      )}
                    </div>

                    <h4 className="text-sm font-extrabold">{t.sections.rules}</h4>
                    {pd.rules.length === 0 ? (
                      <p className="text-xs text-ink-soft">{t.sections.emptyPlans}</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {pd.rules.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-hairline bg-canvas p-3 text-sm">
                            <div className="flex flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold">{r.name}</span>
                                <StatusPill>{t.ruleScopes[r.scopeType]}</StatusPill>
                                {r.isTemporaryOffer && (
                                  <StatusPill tone="gold">
                                    <Sparkles aria-hidden className="size-3" />
                                    {t.fields.tempOfferBadge}
                                  </StatusPill>
                                )}
                              </div>
                              <p className="text-xs text-ink-soft">
                                {r.isTemporaryOffer
                                  ? `${r.bonusRatePercent ? `+${r.bonusRatePercent}%` : ''} ${r.bonusFixedAmount ? `+${formatCurrency(r.bonusFixedAmount, pd.plan.currencyCode, locale)}` : ''}`
                                  : r.calculationType === CommissionCalculationType.Percentage
                                    ? `${r.ratePercent ?? 0}%`
                                    : formatCurrency(r.fixedAmount ?? 0, pd.plan.currencyCode, locale)}
                                {r.brokerageName ? ` · ${r.brokerageName}` : ''}
                                {r.projectName ? ` · ${r.projectName}` : ''}
                              </p>
                            </div>
                            {can('commissions.plans.manage') && (
                              <GlassButton
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={t.actions.delete}
                                onClick={() => deleteRuleMutation.mutate(r.id)}
                              >
                                <Trash2 aria-hidden className="size-4" />
                              </GlassButton>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </QueryView>
            )}
          </GlassCard>
        </div>
      )}

      {isDeveloper && (
        <>
          <CreateCommissionRecordModal
            open={createRecOpen}
            onClose={() => setCreateRecOpen(false)}
            onCreated={(id) => {
              setSelectedRecordId(id);
              setTab('records');
              void invalidate();
            }}
          />
          <CreateCommissionPlanModal
            open={createPlanOpen}
            onClose={() => setCreatePlanOpen(false)}
            onCreated={(id) => {
              setSelectedPlanId(id);
              setTab('plans');
              void invalidate();
            }}
          />
          {activePlanId && (
            <CreateCommissionRuleModal
              open={createRuleOpen}
              planId={activePlanId}
              onClose={() => setCreateRuleOpen(false)}
              onCreated={invalidate}
            />
          )}
        </>
      )}
    </div>
  );
}

function CreateCommissionRecordModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const toast = useToast();
  const [dealId, setDealId] = useState('');
  const [disclose, setDisclose] = useState(true);
  const [eligNotes, setEligNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [preview, setPreview] = useState<CommissionCalculationPreview | null>(null);

  const deals = useQuery({ ...crmDealsQuery({ pageSize: 50 }), enabled: open });

  const previewMutation = useMutation({
    mutationFn: (id: string) => commissionsApi.previewForDeal(id),
    onSuccess: (res) => setPreview(res),
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      commissionsApi.createRecord({
        dealId,
        useAutoCalculation: true,
        isDisclosedToBrokerage: disclose,
        eligibilityNotes: eligNotes.trim() || null,
        internalFinanceNotes: internalNotes.trim() || null,
      }),
    onSuccess: (created) => {
      setDealId('');
      setPreview(null);
      setEligNotes('');
      setInternalNotes('');
      onCreated(created.summary.id);
      onClose();
      toast(locale === 'ar' ? 'تم إنشاء سجل العمولة.' : 'Commission record created.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  return (
    <Modal open={open} onClose={onClose} title={t.actions.newRecord} closeLabel={t.actions.cancel}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!dealId) return;
          createMutation.mutate();
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.deal} *</span>
          <select
            required
            value={dealId}
            onChange={(e) => {
              const id = e.target.value;
              setDealId(id);
              setPreview(null);
              if (id) previewMutation.mutate(id);
            }}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          >
            <option value="">{t.fields.selectDeal}</option>
            {(deals.data?.items ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.dealReference} · {d.customerFullName} ({d.projectName})
              </option>
            ))}
          </select>
        </label>

        {preview && (
          <div className="rounded-panel border border-emerald-deep/30 bg-mint-tint/30 p-3 text-xs">
            <p className="font-bold text-emerald-deep">{preview.ruleSummary}</p>
            <p className="mt-1 font-extrabold text-ink">
              {t.fields.totalAmount}: {formatCurrency(preview.totalCommissionAmount, preview.currencyCode, locale)}
              {preview.bonusAmount > 0
                ? ` (${t.fields.bonusAmount}: +${formatCurrency(preview.bonusAmount, preview.currencyCode, locale)})`
                : ''}
            </p>
          </div>
        )}

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
          <input type="checkbox" checked={disclose} onChange={(e) => setDisclose(e.target.checked)} />
          {t.fields.discloseToggle}
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.eligibilityNotes}</span>
          <input
            type="text"
            value={eligNotes}
            onChange={(e) => setEligNotes(e.target.value)}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.internalFinanceNotes}</span>
          <input
            type="text"
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <GlassButton type="button" variant="ghost" onClick={onClose}>
            {t.actions.cancel}
          </GlassButton>
          <GlassButton type="submit" variant="primary" disabled={!dealId || createMutation.isPending}>
            {t.actions.createRecord}
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
}

function CreateCommissionPlanModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const toast = useToast();
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [terms, setTerms] = useState('');

  const projects = useQuery({ ...projectsQuery, enabled: open });

  const create = useMutation({
    mutationFn: () =>
      commissionsApi.createPlan({
        name: name.trim(),
        projectId: projectId || null,
        eligibilityTerms: terms.trim() || null,
        currencyCode: 'EGP',
        isActive: true,
      }),
    onSuccess: (plan) => {
      setName('');
      setProjectId('');
      setTerms('');
      onCreated(plan.id);
      onClose();
      toast(locale === 'ar' ? 'تم إنشاء خطة العمولات.' : 'Commission plan created.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  return (
    <Modal open={open} onClose={onClose} title={t.actions.newPlan} closeLabel={t.actions.cancel}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create.mutate();
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.planName} *</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.project}</span>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          >
            <option value="">{locale === 'ar' ? 'جميع المشروعات' : 'All Projects'}</option>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.planTerms}</span>
          <input
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <GlassButton type="button" variant="ghost" onClick={onClose}>
            {t.actions.cancel}
          </GlassButton>
          <GlassButton type="submit" variant="primary" disabled={create.isPending}>
            {t.actions.savePlan}
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
}

function CreateCommissionRuleModal({
  open,
  planId,
  onClose,
  onCreated,
}: {
  open: boolean;
  planId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
  const toast = useToast();
  const [name, setName] = useState('');
  const [scope, setScope] = useState<CommissionRuleScopeValue>(CommissionRuleScope.Project);
  const [calcType, setCalcType] = useState<CommissionCalculationTypeValue>(CommissionCalculationType.Percentage);
  const [rate, setRate] = useState('2.5');
  const [fixed, setFixed] = useState('');
  const [isOffer, setIsOffer] = useState(false);

  const create = useMutation({
    mutationFn: () =>
      commissionsApi.createRule(planId, {
        name: name.trim(),
        scopeType: scope,
        calculationType: calcType,
        ratePercent: !isOffer && calcType === CommissionCalculationType.Percentage ? Number(rate) : null,
        fixedAmount: !isOffer && calcType === CommissionCalculationType.FixedAmount ? Number(fixed) : null,
        isTemporaryOffer: isOffer,
        bonusRatePercent: isOffer && calcType === CommissionCalculationType.Percentage ? Number(rate) : null,
        bonusFixedAmount: isOffer && calcType === CommissionCalculationType.FixedAmount ? Number(fixed) : null,
        priority: isOffer ? 30 : 10,
        isActive: true,
      }),
    onSuccess: () => {
      setName('');
      onCreated();
      onClose();
      toast(locale === 'ar' ? 'تمت إضافة قاعدة العمولة.' : 'Commission rule added.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  return (
    <Modal open={open} onClose={onClose} title={t.actions.addRule} closeLabel={t.actions.cancel}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create.mutate();
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          <span>{t.fields.ruleName} *</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
            <span>{t.fields.ruleScope}</span>
            <select
              value={scope}
              onChange={(e) => setScope(Number(e.target.value) as CommissionRuleScopeValue)}
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            >
              {Object.values(CommissionRuleScope).map((s) => (
                <option key={s} value={s}>
                  {t.ruleScopes[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
            <span>{t.fields.calcType}</span>
            <select
              value={calcType}
              onChange={(e) => setCalcType(Number(e.target.value) as CommissionCalculationTypeValue)}
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            >
              {Object.values(CommissionCalculationType).map((c) => (
                <option key={c} value={c}>
                  {t.calcTypes[c]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
          <input type="checkbox" checked={isOffer} onChange={(e) => setIsOffer(e.target.checked)} />
          {t.fields.tempOfferBadge}
        </label>

        {calcType === CommissionCalculationType.Percentage ? (
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
            <span>{isOffer ? t.fields.bonusRate : t.fields.ratePercent} *</span>
            <input
              type="number"
              step="0.05"
              min="0"
              max="100"
              required
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
            <span>{isOffer ? t.fields.bonusFixed : t.fields.fixedAmount} *</span>
            <input
              type="number"
              step="any"
              min="0"
              required
              value={fixed}
              onChange={(e) => setFixed(e.target.value)}
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <GlassButton type="button" variant="ghost" onClick={onClose}>
            {t.actions.cancel}
          </GlassButton>
          <GlassButton type="submit" variant="primary" disabled={create.isPending}>
            {t.actions.saveRule}
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
}

function RecordRow({
  record,
  isDeveloper,
  active,
  onSelect,
}: {
  record: CommissionRecordSummary;
  isDeveloper: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  const { locale } = useLocale();
  const t = commissionsCopy[locale];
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
          <span className="font-mono text-xs font-bold text-emerald-deep">{record.referenceCode}</span>
          <StatusPill tone={commissionStatusTone(record.status)}>{t.statuses[record.status]}</StatusPill>
        </div>
        <p className="font-bold text-ink">
          {record.projectName} · {record.dealReference}
        </p>
        <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
          <span className="truncate">{isDeveloper ? record.brokerageName : record.developerName}</span>
          <span className="font-extrabold text-emerald-deep tabular-nums">
            {formatCurrency(record.totalCommissionAmount, record.currencyCode, locale)}
          </span>
        </div>
      </button>
    </li>
  );
}

function HeroKpi({ icon: Icon, label, value }: { icon: typeof Coins; label: string; value: string }) {
  return (
    <div className="rounded-panel border border-white/15 bg-white/10 p-3 backdrop-blur-xs">
      <div className="flex items-center justify-between text-xs text-mint-tint">
        <span>{label}</span>
        <Icon aria-hidden className="size-4" />
      </div>
      <p className="mt-1 text-xl font-extrabold text-white tabular-nums">{value}</p>
    </div>
  );
}

function MoneyCell({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-xs text-ink-soft">{label}</p>
      <p className={cn('tabular-nums', strong ? 'font-extrabold text-emerald-deep' : 'font-semibold text-ink')}>
        {value}
      </p>
    </div>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold text-ink wrap-anywhere">{value}</dd>
    </div>
  );
}
