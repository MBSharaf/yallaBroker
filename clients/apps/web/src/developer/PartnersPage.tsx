import { useQuery } from '@tanstack/react-query';
import { catalog, developerAds, formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, DataTable, GlassButton, GlassCard, GlassSwitch, Kpis, Notice, StatusPill, TextField, useLocale, Who } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { onFields } from '../account/onFields';
import { developerReportQuery } from '../knowledge/queries';
import { UpgradeCard } from '../portal/PlanGate';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { developerCopy } from './copy';
import { brokerageSearchQuery, DEVELOPER_KEY, partnersQuery } from './queries';
import { useNow } from '../session/useNow';

const YEAR = 365 * 86_400_000;

export function PartnersPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale].partners;
  const own = developerCopy[locale];
  const { can, locked } = usePermissions();
  const closed = locked('vip_partners');
  const [show, setShow] = useState<'all' | 'vip' | 'rest'>('all');
  const now = useNow();
  const range = { fromUtc: new Date(now - YEAR).toISOString() };
  const partners = useQuery(partnersQuery);
  const reach = useQuery({ queryKey: ['developer', 'reach'], queryFn: developerAds.reach, enabled: can('projects.view') }).data;
  const active = useQuery({ ...developerReportQuery(range), enabled: can('reports.view') && !locked('reports') }).data?.crm.topBrokerages ?? [];
  const add = useAction(catalog.addPartner, { done: t.added, refresh: [DEVELOPER_KEY] });
  const remove = useAction(catalog.removePartner, { done: t.removed, refresh: [DEVELOPER_KEY] });
  const error = add.error ?? remove.error;

  return (
    <QueryView query={partners} shape="cards">
      {(vip) => {
        const isVip = (id: string) => vip.some((partner) => partner.brokerageId === id);
        const rows = active.filter((company) => show === 'all' || isVip(company.companyId) === (show === 'vip'));
        return (
          <div className="s-row">
            <Kpis
              items={[
                { label: own.followers, value: reach?.followingCompanies ?? '—' },
                { label: own.brokers, value: reach?.followingBrokers ?? '—' },
                { label: own.active, value: active.length },
                { label: own.vip, value: vip.length },
              ]}
            />
            {error && <Notice tone="danger">{error}</Notice>}
            {/* Partners from a bigger plan stay listed, so their access can still be ended. */}
            <div className={closed ? 's-row' : 's-row s-g53'}>
              {closed ? <UpgradeCard feature="vip_partners" /> : <GlassCard>
                <div className="s-hd">
                  <h2 className="s-h2">{own.strongest}</h2>
                  <div className="s-chips">
                    {([['all', own.all], ['vip', own.onlyVip], ['rest', own.notVip]] as const).map(([value, label]) => (
                      <button key={value} type="button" className="s-pill s-sm" aria-pressed={show === value} onClick={() => setShow(value)}>{label}</button>
                    ))}
                  </div>
                </div>
                {rows.length === 0 ? (
                  <p className="s-sub py-8 text-center">{own.noCompanies}</p>
                ) : (
                  <DataTable
                    label={own.strongest}
                    rows={rows}
                    rowKey={(row) => row.companyId}
                    columns={[
                      { key: 'company', header: own.company, cell: (row) => <Who name={row.companyName} /> },
                      { key: 'clients', header: own.clients, cell: (row) => row.leadsCount },
                      { key: 'deals', header: own.deals, cell: (row) => row.dealsCount },
                      { key: 'sales', header: own.sales, cell: (row) => formatMoney(row.closedDealValue, locale, true) },
                      {
                        key: 'vip',
                        header: 'VIP',
                        cell: (row) => (
                          <GlassSwitch
                            aria-label={own.vipToggle(row.companyName)}
                            checked={isVip(row.companyId)}
                            disabled={add.busy || remove.busy}
                            onCheckedChange={(on) => (on ? add : remove).run(row.companyId)}
                          />
                        ),
                      },
                    ]}
                  />
                )}
              </GlassCard>}
              <div className="s-stack">
                <section className="s-card s-deep flex flex-col gap-3">
                  <div>
                    <h2 className="s-h2">{own.vipTitle}</h2>
                    <p className="s-sub">{own.vipText}</p>
                  </div>
                  {vip.length === 0 && <p className="s-sub">{t.none}</p>}
                  <ul className="grid gap-2">
                    {vip.map((partner) => (
                      <li key={partner.brokerageId} className="flex items-center justify-between gap-2">
                        <Who name={partner.name} />
                        <GlassButton size="sm" variant="glass" disabled={remove.busy} aria-label={`${t.remove}: ${partner.name}`} onClick={() => remove.run(partner.brokerageId)}>{t.remove}</GlassButton>
                      </li>
                    ))}
                  </ul>
                  <Link to="/portal/projects" className={`${buttonClass()} self-start`}>{own.setUnits}</Link>
                </section>
                {!closed && <FindCompany isVip={isVip} busy={add.busy} onAdd={add.run} />}
              </div>
            </div>
          </div>
        );
      }}
    </QueryView>
  );
}

function FindCompany({ isVip, busy, onAdd }: { isVip: (id: string) => boolean; busy: boolean; onAdd: (id: string) => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  const [name, setName] = useState('');
  const results = useQuery({ ...brokerageSearchQuery(name), enabled: name.length > 1 });
  return (
    <GlassCard className="flex flex-col gap-3">
      <h2 className="s-h2">{own.find}</h2>
      <form role="search" aria-label={own.find} className="flex items-end gap-2" onSubmit={onFields<'name'>((fields) => setName(fields.name))}>
        <TextField name="name" label={t.partners.search} minLength={2} required className="min-w-0 flex-1" />
        <GlassButton type="submit" variant="glass">{t.searchButton}</GlassButton>
      </form>
      {results.isEnabled && (
        <QueryView query={results}>
          {(items) =>
            items.length === 0 ? (
              <p role="status" className="s-sub py-3 text-center">{t.partners.noResults}</p>
            ) : (
              <ul className="grid gap-2">
                {items.map((company) => (
                  <li key={company.id} className="flex items-center justify-between gap-2">
                    <Who name={company.name}>{company.isPlatformVip && <StatusPill tone="vip" className="ms-2">VIP</StatusPill>}</Who>
                    <GlassButton size="sm" variant="glass" disabled={busy || isVip(company.id)} aria-label={`${t.partners.add}: ${company.name}`} onClick={() => onAdd(company.id)}>{t.partners.add}</GlassButton>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      )}
    </GlassCard>
  );
}
