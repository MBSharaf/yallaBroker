import { Tabs } from '@base-ui/react/tabs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  canOfferDealFor,
  companyControl,
  crmApi,
  DEAL_STAGES_ORDERED,
  DealStatus,
  errorMessage,
  formatAgo,
  formatCurrency,
  formatDate,
  formatMoney,
  LeadStatus,
  type DealStatusValue,
  type LeadStatusValue,
  type LeadSummary,
} from '@yallabroker/core';
import { activityText, clientControlCopy, crmCopy } from '@yallabroker/core/copy';
import {
  Avatar,
  GlassButton,
  GlassCard,
  Kpis,
  Notice,
  SegmentedTabs,
  StatusPill,
  useLocale,
  useToast,
} from '@yallabroker/ui';
import {
  FileText,
  Lock,
  MessageSquarePlus,
  Plus,
  Search,
} from '@yallabroker/ui/icons';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { AnswerTime, ClientTiming } from '../control/ClientTiming';
import { DealOfferDialog } from '../control/DealOfferDialog';
import { ExcelButton } from '../control/ExcelButton';
import { LeadFollowUps, MyFollowUps } from '../control/FollowUps';
import { MoveClientsButton } from '../control/MoveClientsButton';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { dealStatusTone, leadStatusTone } from './crmStyles';
import { DealBoard } from './DealBoard';
import { CRM_KEY, crmDealDetailQuery, crmLeadDetailQuery, crmPipelineQuery } from './queries';
import { RegisterCilModal } from './RegisterCilModal';
import { revealDetail } from '../session/revealDetail';

export function PipelinePage() {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const { can } = usePermissions();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const initialLeadId = searchParams.get('leadId');
  const initialDealId = searchParams.get('dealId');
  const [tab, setTab] = useState<'leads' | 'deals'>(initialDealId || searchParams.get('tab') === 'deals' ? 'deals' : 'leads');
  const [search, setSearch] = useState('');
  const [leadStatus, setLeadStatus] = useState('');
  const [dealStatus, setDealStatus] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(initialLeadId);
  // A reminder links to its client on this same page, so the address can change while the page stays.
  const [openedLeadId, setOpenedLeadId] = useState(initialLeadId);
  if (initialLeadId !== openedLeadId) {
    setOpenedLeadId(initialLeadId);
    setSelectedLeadId(initialLeadId);
    setTab('leads');
  }
  const [selectedDealId, setSelectedDealId] = useState<string | null>(initialDealId);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [offeredLead, setOfferedLead] = useState<LeadSummary | null>(null);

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
      <QueryView query={pipeline} shape="table">
        {(data) => (
          <>
            <Kpis
              items={[
                { label: t.pipeline.kpis.totalLeads, value: data.totalLeads },
                { label: t.pipeline.kpis.pendingLeads, value: data.pendingLeads },
                { label: t.pipeline.kpis.activeDeals, value: data.activeDeals },
                { label: t.pipeline.kpis.soldValue, value: formatMoney(data.totalSoldValue, locale, true) },
              ]}
            />

            <MyFollowUps linkTo={(leadId) => `/portal/pipeline?leadId=${leadId}`} />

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
                {can('pipeline.leads.create') && (
                  <GlassButton type="button" variant="warm" onClick={() => setRegisterOpen(true)}>
                    <Plus aria-hidden className="size-4" />
                    {t.pipeline.registerCta}
                  </GlassButton>
                )}
                {can('pipeline.clients.move') && can('team.view') && <MoveClientsButton leads={data.leads.items} />}
                {can('reports.export') && <ExcelButton name="clients" load={companyControl.clientsFile} />}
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

            {tab === 'deals' && data.deals.items.length > 0 && (
              <DealBoard
                deals={data.deals.items}
                selectedId={activeDealId}
                onSelect={setSelectedDealId}
                partner={(deal) => deal.developerName}
              />
            )}
            <div className={tab === 'leads' ? 's-row s-g53' : 's-row'}>
              {tab === 'leads' && (
                <GlassCard className="self-start p-3!">
                  {data.leads.items.length === 0 ? (
                    <p className="py-10 text-center text-sm text-ink-soft">{t.pipeline.emptyLeads}</p>
                  ) : (
                    <ul className="s-list">
                      {data.leads.items.map((lead) => (
                        <li key={lead.id} className="s-list">
                          <button
                            type="button"
                            aria-current={lead.id === activeLeadId ? 'true' : undefined}
                            onClick={() => {
                              setSelectedLeadId(lead.id);
                              setEditingLeadId(null);
                              revealDetail();
                            }}
                          >
                            <Avatar name={lead.customerFullName} />
                            <span className="min-w-0 flex-1 font-medium">
                              <bdi className="block truncate">{lead.customerFullName}</bdi>
                              <small className="truncate">
                                <bdi>{lead.unitCode ?? lead.projectName}</bdi> · <bdi>{lead.developerName}</bdi>
                              </small>
                              <small>{formatAgo(lead.submittedAtUtc, locale)}</small>
                            </span>
                            <StatusPill tone={leadStatusTone(lead.status)}>{t.leadStatuses[lead.status]}</StatusPill>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </GlassCard>
              )}

              <GlassCard id="detail" className="flex scroll-mt-20 flex-col gap-4">
                {tab === 'leads' ? (
                  !activeLeadId ? (
                    <p className="py-10 text-center text-sm text-ink-soft">{t.pipeline.emptyLeads}</p>
                  ) : (
                    <QueryView query={leadDetail}>
                      {(ld) => {
                        const s = ld.summary;
                        const isEditing = editingLeadId === s.id;
                        const hasOpenDeal = data.deals.items.some((deal) => deal.leadId === s.id && deal.status !== DealStatus.Lost && deal.status !== DealStatus.Rejected);
                        return (
                          <>
                            <div className="s-hd mb-0">
                              <div>
                                <h2 className="s-h2 text-xl"><bdi>{s.customerFullName}</bdi></h2>
                                <p className="s-sub">
                                  <bdi>{s.projectName}</bdi>
                                  {s.unitCode && <> · <bdi>{s.unitCode}</bdi></>} · <bdi>{s.developerName}</bdi>
                                </p>
                              </div>
                              <StatusPill tone={leadStatusTone(s.status)}>{t.leadStatuses[s.status]}</StatusPill>
                            </div>
                            <div className="s-receipt">
                              <span className="block">{t.receipt.fixedTime}</span>
                              <b>{formatDate(s.submittedAtUtc, locale)}</b>
                              <bdi dir="ltr">{s.referenceCode}</bdi>
                            </div>
                            <ClientTiming lead={s} />
                            {can('pipeline.leads.create') && canOfferDealFor(s) && !hasOpenDeal && (
                              <GlassButton type="button" className="self-start" onClick={() => setOfferedLead(s)}>{clientControlCopy[locale].offer}</GlassButton>
                            )}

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
                                      <GlassButton type="submit" variant="primary" size="sm" busy={updateCore.isPending}>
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

                            <LeadFollowUps key={s.id} leadId={s.id} />

                            <section className="flex flex-col gap-3">
                              <h3 className="text-sm font-semibold">{t.notes.title}</h3>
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
                                        <span className="font-semibold">{n.authorDisplayName}</span>
                                        <span className="text-xs text-ink-soft">{formatAgo(n.createdAtUtc, locale)}</span>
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
                                {ld.history.map((h) => (
                                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                                    <span>
                                      <strong className="text-emerald-deep">{h.actorDisplayName}</strong> — {activityText(h.summary, locale)}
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
                                <span className="tabular-nums text-xs font-semibold text-emerald-deep">{s.dealReference}</span>
                                <StatusPill tone={dealStatusTone(s.status)}>{t.dealStatuses[s.status]}</StatusPill>
                              </div>
                              <h2 className="text-xl font-semibold">{s.customerFullName}</h2>
                              <p className="text-sm font-semibold text-emerald-deep tabular-nums">
                                {formatCurrency(s.dealValue, s.currencyCode, locale)}
                              </p>
                              <p className="text-xs text-ink-soft">
                                {s.developerName} · {s.projectName}
                                {s.unitCode ? ` · ${s.unitCode}` : ''}
                              </p>
                            </div>
                            <span className="text-xs text-ink-soft">{formatDate(s.createdAtUtc, locale)}</span>
                          </div>
                          <div className="s-chips empty:hidden"><AnswerTime dueAtUtc={s.responseDueAtUtc} /></div>

                          {dd.documents.length > 0 && (
                            <section className="flex flex-col gap-2">
                              <h3 className="text-sm font-semibold">{t.documents.title}</h3>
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
                                      className="text-xs font-semibold text-emerald-deep hover:underline"
                                    >
                                      {t.documents.download}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            </section>
                          )}

                          <section className="flex flex-col gap-3">
                            <h3 className="text-sm font-semibold">{t.notes.title}</h3>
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
                                      <span className="font-semibold">{n.authorDisplayName}</span>
                                      <span className="text-xs text-ink-soft">{formatAgo(n.createdAtUtc, locale)}</span>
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
                              {dd.history.map((h) => (
                                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                                  <span>
                                    <strong className="text-emerald-deep">{h.actorDisplayName}</strong> — {activityText(h.summary, locale)}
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

      {offeredLead && <DealOfferDialog lead={offeredLead} onClose={() => setOfferedLead(null)} />}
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
