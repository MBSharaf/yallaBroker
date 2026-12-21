import { Tabs } from '@base-ui/react/tabs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  crmApi,
  DEAL_STAGES_ORDERED,
  errorMessage,
  formatAgo,
  formatCurrency,
  formatDate,
  formatMoney,
  LeadStatus,
  type DealStatusValue,
  type LeadStatusValue,
} from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  cn,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  Notice,
  SegmentedTabs,
  StatusPill,
  useLocale,
  useToast,
} from '@yallabroker/ui';
import {
  Briefcase,
  CheckCircle2,
  FileText,
  Lock,
  MessageSquarePlus,
  Plus,
  Search,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { dealStatusTone, leadStatusTone } from './crmStyles';
import { CRM_KEY, crmDealDetailQuery, crmLeadDetailQuery, crmPipelineQuery } from './queries';
import { RegisterCilModal } from './RegisterCilModal';

export function PipelinePage() {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const { can } = usePermissions();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const initialLeadId = searchParams.get('leadId');
  const initialDealId = searchParams.get('dealId');
  const [tab, setTab] = useState<'leads' | 'deals'>(initialDealId ? 'deals' : 'leads');
  const [search, setSearch] = useState('');
  const [leadStatus, setLeadStatus] = useState('');
  const [dealStatus, setDealStatus] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(initialLeadId);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(initialDealId);
  const [registerOpen, setRegisterOpen] = useState(false);

  const pipeline = useQuery(
    crmPipelineQuery({
      search: search.trim() || undefined,
      leadStatus: leadStatus ? (Number(leadStatus) as LeadStatusValue) : undefined,
      dealStatus: dealStatus ? (Number(dealStatus) as DealStatusValue) : undefined,
    }),
  );

  const activeLeadId = selectedLeadId ?? pipeline.data?.leads.items[0]?.id ?? null;
  const activeDealId = selectedDealId ?? pipeline.data?.deals.items[0]?.id ?? null;

  const leadDetail = useQuery({
    ...crmLeadDetailQuery(activeLeadId ?? ''),
    enabled: tab === 'leads' && activeLeadId !== null,
  });

  const dealDetail = useQuery({
    ...crmDealDetailQuery(activeDealId ?? ''),
    enabled: tab === 'deals' && activeDealId !== null,
  });

  const [noteContent, setNoteContent] = useState('');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: CRM_KEY });
    void queryClient.invalidateQueries({ queryKey: ['brokerage'] });
  };

  const addLeadNote = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      crmApi.addLeadNote(id, { content, isInternal: false }),
    onSuccess: () => {
      setNoteContent('');
      invalidate();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const addDealNote = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      crmApi.addDealNote(id, { content, isInternal: false }),
    onSuccess: () => {
      setNoteContent('');
      invalidate();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const updateCore = useMutation({
    mutationFn: ({ id, name, phone, rowVersion }: { id: string; name: string; phone: string; rowVersion: string }) =>
      crmApi.updateLeadByBroker(id, { customerFullName: name, customerPhone: phone, rowVersion }),
    onSuccess: () => {
      setEditingLeadId(null);
      invalidate();
      toast(locale === 'ar' ? 'تم تحديث بيانات العميل.' : 'Client details updated.', 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const handleNoteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    if (tab === 'leads' && activeLeadId) {
      addLeadNote.mutate({ id: activeLeadId, content: noteContent.trim() });
    } else if (tab === 'deals' && activeDealId) {
      addDealNote.mutate({ id: activeDealId, content: noteContent.trim() });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <QueryView query={pipeline}>
        {(data) => (
          <>
            <EmeraldHeroCard className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold sm:text-3xl">{t.pipeline.title}</h2>
                  <p className="mt-1 max-w-2xl text-sm text-mint-tint">{t.pipeline.subtitle}</p>
                </div>
                {can('pipeline.leads.create') && (
                  <GlassButton type="button" variant="glass" onClick={() => setRegisterOpen(true)}>
                    <Plus aria-hidden className="size-4" />
                    {t.pipeline.registerCta}
                  </GlassButton>
                )}
              </div>

              <BentoGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                <HeroKpi icon={UserPlus} label={t.pipeline.kpis.totalLeads} value={String(data.totalLeads)} />
                <HeroKpi icon={Briefcase} label={t.pipeline.kpis.pendingLeads} value={String(data.pendingLeads)} />
                <HeroKpi icon={CheckCircle2} label={t.pipeline.kpis.acceptedLeads} value={String(data.acceptedLeads)} />
                <HeroKpi icon={TrendingUp} label={t.pipeline.kpis.activeDeals} value={String(data.activeDeals)} />
                <HeroKpi icon={Lock} label={t.pipeline.kpis.reservedDeals} value={String(data.reservedOrContractedDeals)} />
                <HeroKpi
                  icon={TrendingUp}
                  label={t.pipeline.kpis.soldValue}
                  value={formatMoney(data.totalSoldValue, locale, true)}
                />
              </BentoGrid>
            </EmeraldHeroCard>

            <GlassCard className="flex flex-wrap items-center justify-between gap-3">
              <Tabs.Root
                value={tab}
                onValueChange={(value) => {
                  setTab(value as 'leads' | 'deals');
                  setNoteContent('');
                }}
              >
                <SegmentedTabs
                  label={t.pipeline.title}
                  options={[
                    { value: 'leads', label: `${t.pipeline.tabs.leads} (${data.leads.totalCount})` },
                    { value: 'deals', label: `${t.pipeline.tabs.deals} (${data.deals.totalCount})` },
                  ]}
                />
              </Tabs.Root>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-52">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.pipeline.filters.search}
                    className="w-full rounded-panel border border-hairline bg-canvas py-2 ps-9 pe-3 text-sm text-ink"
                  />
                </div>
                {tab === 'leads' ? (
                  <select
                    aria-label={t.pipeline.filters.allStatuses}
                    value={leadStatus}
                    onChange={(e) => setLeadStatus(e.target.value)}
                    className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                  >
                    <option value="">{t.pipeline.filters.allStatuses}</option>
                    {Object.values(LeadStatus).map((st) => (
                      <option key={st} value={st}>
                        {t.leadStatuses[st]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    aria-label={t.pipeline.filters.allStatuses}
                    value={dealStatus}
                    onChange={(e) => setDealStatus(e.target.value)}
                    className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                  >
                    <option value="">{t.pipeline.filters.allStatuses}</option>
                    {DEAL_STAGES_ORDERED.map((st) => (
                      <option key={st} value={st}>
                        {t.dealStatuses[st]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </GlassCard>

            <div className="grid gap-6 lg:grid-cols-12">
              <GlassCard className="flex flex-col gap-2 lg:col-span-5">
                {tab === 'leads' ? (
                  data.leads.items.length === 0 ? (
                    <p className="py-10 text-center text-sm text-ink-soft">{t.pipeline.emptyLeads}</p>
                  ) : (
                    <ul className="divide-y divide-hairline">
                      {data.leads.items.map((lead) => (
                        <li key={lead.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLeadId(lead.id);
                              setEditingLeadId(null);
                            }}
                            className={cn(
                              'flex w-full cursor-pointer flex-col gap-1 rounded-panel px-3 py-3 text-start transition-colors hover:bg-mint-tint/30',
                              lead.id === activeLeadId && 'bg-mint-tint/50',
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-emerald-deep">
                                {lead.referenceCode}
                              </span>
                              <StatusPill tone={leadStatusTone(lead.status)}>
                                {t.leadStatuses[lead.status]}
                              </StatusPill>
                            </div>
                            <p className="font-bold text-ink">{lead.customerFullName}</p>
                            <p className="text-xs text-ink-soft">
                              {lead.developerName} · {lead.projectName}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                ) : data.deals.items.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-soft">{t.pipeline.emptyDeals}</p>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {data.deals.items.map((deal) => (
                      <li key={deal.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedDealId(deal.id)}
                          className={cn(
                            'flex w-full cursor-pointer flex-col gap-1 rounded-panel px-3 py-3 text-start transition-colors hover:bg-mint-tint/30',
                            deal.id === activeDealId && 'bg-mint-tint/50',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-emerald-deep">
                              {deal.dealReference}
                            </span>
                            <StatusPill tone={dealStatusTone(deal.status)}>
                              {t.dealStatuses[deal.status]}
                            </StatusPill>
                          </div>
                          <p className="font-bold text-ink">{deal.customerFullName}</p>
                          <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
                            <span>
                              {deal.developerName} · {deal.projectName}
                            </span>
                            <span className="font-bold text-emerald-deep tabular-nums">
                              {formatCurrency(deal.dealValue, deal.currencyCode, locale)}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </GlassCard>

              <GlassCard className="flex flex-col gap-5 lg:col-span-7">
                {tab === 'leads' ? (
                  !activeLeadId ? (
                    <p className="py-10 text-center text-sm text-ink-soft">{t.pipeline.emptyLeads}</p>
                  ) : (
                    <QueryView query={leadDetail}>
                      {(ld) => {
                        const s = ld.summary;
                        const isEditing = editingLeadId === s.id;
                        return (
                          <>
                            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                              <div>
                                <div className="mb-1 flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-emerald-deep">{s.referenceCode}</span>
                                  <StatusPill tone={leadStatusTone(s.status)}>{t.leadStatuses[s.status]}</StatusPill>
                                </div>
                                <h3 className="text-xl font-extrabold">{s.customerFullName}</h3>
                                <p className="text-sm text-ink-soft">
                                  {s.developerName} · {s.projectName}
                                  {s.unitCode ? ` · ${s.unitCode}` : ''}
                                </p>
                              </div>
                              <span className="text-xs text-ink-soft">
                                {formatDate(s.submittedAtUtc, locale)}
                              </span>
                            </div>

                            {s.rejectionReason && (
                              <Notice tone="danger">
                                {t.pipeline.rejectionBanner} {s.rejectionReason}
                              </Notice>
                            )}
                            {s.updateRequestMessage && (
                              <Notice tone="gold">
                                {t.pipeline.updateRequestedBanner} {s.updateRequestMessage}
                              </Notice>
                            )}
                            {!s.canBrokerEditCoreFields && (
                              <Notice tone="gold">
                                <span className="inline-flex items-center gap-1.5">
                                  <Lock aria-hidden className="size-4 shrink-0" />
                                  {t.pipeline.coreLockedBanner}
                                </span>
                              </Notice>
                            )}

                            {s.canBrokerEditCoreFields && can('pipeline.leads.edit_allowed') && (
                              <div className="rounded-panel border border-hairline bg-canvas p-4">
                                {isEditing ? (
                                  <form
                                    className="flex flex-col gap-3"
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      updateCore.mutate({
                                        id: s.id,
                                        name: editName.trim(),
                                        phone: editPhone.trim(),
                                        rowVersion: s.rowVersion,
                                      });
                                    }}
                                  >
                                    <div className="grid gap-3 sm:grid-cols-2">
                                      <input
                                        required
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        className="rounded-panel border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                                      />
                                      <input
                                        required
                                        dir="ltr"
                                        value={editPhone}
                                        onChange={(e) => setEditPhone(e.target.value)}
                                        className="rounded-panel border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                                      />
                                    </div>
                                    <div className="flex justify-end gap-2">
                                      <GlassButton
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setEditingLeadId(null)}
                                      >
                                        {t.registerForm.cancel}
                                      </GlassButton>
                                      <GlassButton type="submit" variant="primary" size="sm" disabled={updateCore.isPending}>
                                        {t.pipeline.saveCore}
                                      </GlassButton>
                                    </div>
                                  </form>
                                ) : (
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-sm text-ink-soft" dir="ltr">
                                      {s.customerPhone}
                                    </span>
                                    <GlassButton
                                      type="button"
                                      variant="glass"
                                      size="sm"
                                      onClick={() => {
                                        setEditName(s.customerFullName);
                                        setEditPhone(s.customerPhone);
                                        setEditingLeadId(s.id);
                                      }}
                                    >
                                      {t.pipeline.editCoreTitle}
                                    </GlassButton>
                                  </div>
                                )}
                              </div>
                            )}

                            <section className="flex flex-col gap-3">
                              <h4 className="text-sm font-extrabold">{t.notes.title}</h4>
                              {can('pipeline.leads.notes.add') && (
                                <form className="flex flex-col gap-2" onSubmit={handleNoteSubmit}>
                                  <textarea
                                    rows={2}
                                    value={noteContent}
                                    onChange={(e) => setNoteContent(e.target.value)}
                                    placeholder={t.notes.placeholder}
                                    className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                                  />
                                  <div className="flex justify-end">
                                    <GlassButton
                                      type="submit"
                                      variant="primary"
                                      size="sm"
                                      disabled={!noteContent.trim() || addLeadNote.isPending}
                                    >
                                      <MessageSquarePlus aria-hidden className="size-4" />
                                      {t.notes.addButton}
                                    </GlassButton>
                                  </div>
                                </form>
                              )}
                              {ld.notes.length === 0 ? (
                                <p className="text-xs text-ink-soft">{t.notes.empty}</p>
                              ) : (
                                <ul className="flex flex-col gap-2">
                                  {ld.notes.map((n) => (
                                    <li key={n.id} className="rounded-panel border border-hairline bg-canvas p-3 text-sm">
                                      <div className="mb-1 flex items-center justify-between gap-2">
                                        <span className="font-bold">{n.authorDisplayName}</span>
                                        <span className="text-xs text-ink-soft">{formatAgo(n.createdAtUtc, locale)}</span>
                                      </div>
                                      <p className="wrap-anywhere text-ink">{n.content}</p>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </section>

                            <section className="flex flex-col gap-2 border-t border-hairline pt-4">
                              <h4 className="text-sm font-extrabold">{t.timeline.title}</h4>
                              <ol className="divide-y divide-hairline">
                                {ld.history.map((h) => (
                                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                                    <span>
                                      <strong className="text-emerald-deep">{h.actorDisplayName}</strong> — {h.summary}
                                    </span>
                                    <span className="text-ink-soft">{formatDate(h.occurredAtUtc, locale)}</span>
                                  </li>
                                ))}
                              </ol>
                            </section>
                          </>
                        );
                      }}
                    </QueryView>
                  )
                ) : !activeDealId ? (
                  <p className="py-10 text-center text-sm text-ink-soft">{t.pipeline.emptyDeals}</p>
                ) : (
                  <QueryView query={dealDetail}>
                    {(dd) => {
                      const s = dd.summary;
                      return (
                        <>
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                            <div>
                              <div className="mb-1 flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-emerald-deep">{s.dealReference}</span>
                                <StatusPill tone={dealStatusTone(s.status)}>{t.dealStatuses[s.status]}</StatusPill>
                              </div>
                              <h3 className="text-xl font-extrabold">{s.customerFullName}</h3>
                              <p className="text-sm font-bold text-emerald-deep tabular-nums">
                                {formatCurrency(s.dealValue, s.currencyCode, locale)}
                              </p>
                              <p className="text-xs text-ink-soft">
                                {s.developerName} · {s.projectName}
                                {s.unitCode ? ` · ${s.unitCode}` : ''}
                              </p>
                            </div>
                            <span className="text-xs text-ink-soft">{formatDate(s.createdAtUtc, locale)}</span>
                          </div>

                          {dd.documents.length > 0 && (
                            <section className="flex flex-col gap-2">
                              <h4 className="text-sm font-extrabold">{t.documents.title}</h4>
                              <ul className="divide-y divide-hairline rounded-panel border border-hairline bg-canvas px-3">
                                {dd.documents.map((doc) => (
                                  <li key={doc.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                                    <span className="inline-flex items-center gap-1.5 truncate font-semibold">
                                      <FileText aria-hidden className="size-4 text-emerald-deep" />
                                      {doc.fileName}
                                    </span>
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
                            </section>
                          )}

                          <section className="flex flex-col gap-3">
                            <h4 className="text-sm font-extrabold">{t.notes.title}</h4>
                            {can('pipeline.leads.notes.add') && (
                              <form className="flex flex-col gap-2" onSubmit={handleNoteSubmit}>
                                <textarea
                                  rows={2}
                                  value={noteContent}
                                  onChange={(e) => setNoteContent(e.target.value)}
                                  placeholder={t.notes.placeholder}
                                  className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
                                />
                                <div className="flex justify-end">
                                  <GlassButton
                                    type="submit"
                                    variant="primary"
                                    size="sm"
                                    disabled={!noteContent.trim() || addDealNote.isPending}
                                  >
                                    <MessageSquarePlus aria-hidden className="size-4" />
                                    {t.notes.addButton}
                                  </GlassButton>
                                </div>
                              </form>
                            )}
                            {dd.notes.length === 0 ? (
                              <p className="text-xs text-ink-soft">{t.notes.empty}</p>
                            ) : (
                              <ul className="flex flex-col gap-2">
                                {dd.notes.map((n) => (
                                  <li key={n.id} className="rounded-panel border border-hairline bg-canvas p-3 text-sm">
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                      <span className="font-bold">{n.authorDisplayName}</span>
                                      <span className="text-xs text-ink-soft">{formatAgo(n.createdAtUtc, locale)}</span>
                                    </div>
                                    <p className="wrap-anywhere text-ink">{n.content}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </section>

                          <section className="flex flex-col gap-2 border-t border-hairline pt-4">
                            <h4 className="text-sm font-extrabold">{t.timeline.title}</h4>
                            <ol className="divide-y divide-hairline">
                              {dd.history.map((h) => (
                                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                                  <span>
                                    <strong className="text-emerald-deep">{h.actorDisplayName}</strong> — {h.summary}
                                  </span>
                                  <span className="text-ink-soft">{formatDate(h.occurredAtUtc, locale)}</span>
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
          </>
        )}
      </QueryView>

      <RegisterCilModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onIssued={(r) => {
          setTab('leads');
          setSelectedLeadId(r.leadId);
        }}
      />
    </div>
  );
}

function HeroKpi({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Briefcase;
  label: string;
  value: string;
}) {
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
