import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CompanyType, crmApi, formatAgo, formatMoney, LeadReviewDecision, LeadStatus, type DealSummary, type LeadSummary } from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Handshake from 'lucide-react-native/icons/handshake';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Users from 'lucide-react-native/icons/users';
import { useDeferredValue, useState } from 'react';
import { View } from 'react-native';
import { CRM_KEY } from '../../control/queries';
import { dealTone, leadTone } from '../../crm/tones';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useCurrentUser } from '../../session/session';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Empty } from '../../ui/Empty';
import { Facts } from '../../ui/Facts';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { Row } from '../../ui/Row';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const PAGE = 50;
type Section = 'leads' | 'deals';

/** Clients and deals: a broker's own, or for a developer those of every brokerage. */
export default function PipelineTabScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = crmCopy[locale];
  const user = useCurrentUser();
  const { can } = usePermissions();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;
  const [section, setSection] = useState<Section>('leads');
  const [search, setSearch] = useState('');

  // The server searches all of them, not only the ones on this screen.
  const word = useDeferredValue(search.trim()) || undefined;
  const filter = { search: word, pageSize: PAGE };
  const mine = useQuery({ queryKey: [...CRM_KEY, 'pipeline', word], queryFn: () => crmApi.pipeline(filter), enabled: !isDeveloper, placeholderData: keepPreviousData });
  const leads = useQuery({ queryKey: [...CRM_KEY, 'dev-leads', word], queryFn: () => crmApi.listLeads(filter), enabled: isDeveloper, placeholderData: keepPreviousData });
  const deals = useQuery({ queryKey: [...CRM_KEY, 'dev-deals', word], queryFn: () => crmApi.listDeals(filter), enabled: isDeveloper, placeholderData: keepPreviousData });
  const refresh = () => (isDeveloper ? Promise.all([leads.refetch(), deals.refetch()]) : mine.refetch());

  return (
    <Screen wide tab="main" title={tr('Clients & Deals', 'العملاء والصفقات')} onRefresh={refresh}>
      {!isDeveloper && can('pipeline.leads.create') && <Button variant="warm" icon={UserPlus} label={t.pipeline.registerCta} onPress={() => router.push('/crm/register-lead')} />}
      {mine.data && !isDeveloper && (
        <Card hero>
          <Facts
            onHero
            items={[
              { label: t.pipeline.kpis.totalLeads, value: mine.data.totalLeads },
              { label: t.pipeline.kpis.activeDeals, value: mine.data.activeDeals },
              { label: t.pipeline.kpis.soldValue, value: formatMoney(mine.data.totalSoldValue, locale, true) },
            ]}
          />
        </Card>
      )}
      <Choices<Section>
        line
        label={tr('Clients & Deals', 'العملاء والصفقات')}
        value={section}
        onChange={setSection}
        options={[
          { value: 'leads', label: isDeveloper ? t.developerCrm.leadsTitle : t.pipeline.tabs.leads },
          { value: 'deals', label: isDeveloper ? t.developerCrm.dealsTitle : t.pipeline.tabs.deals },
        ]}
      />
      <Field label={tr('Search by name, unit or project', 'دور بالاسم أو الوحدة أو المشروع')} value={search} onChangeText={setSearch} returnKeyType="search" />
      {section === 'leads' ? (
        isDeveloper ? (
          <QueryView query={leads}>{(page) => <LeadList leads={page.items} isDeveloper />}</QueryView>
        ) : (
          <QueryView query={mine}>{(data) => <LeadList leads={data.leads.items} isDeveloper={false} />}</QueryView>
        )
      ) : isDeveloper ? (
        <QueryView query={deals}>{(page) => <DealList deals={page.items} isDeveloper />}</QueryView>
      ) : (
        <QueryView query={mine}>{(data) => <DealList deals={data.deals.items} isDeveloper={false} />}</QueryView>
      )}
    </Screen>
  );
}

function LeadList({ leads, isDeveloper }: { leads: LeadSummary[]; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const { can } = usePermissions();
  const accept = useAction((id: string) => crmApi.reviewLead(id, { decision: LeadReviewDecision.Accept }), { refresh: [CRM_KEY] });
  if (leads.length === 0) return <Empty icon={Users} title={isDeveloper ? t.developerCrm.emptyLeads : t.pipeline.emptyLeads} />;
  return (
    <Card style={{ gap: 0 }}>
      {accept.error && <Notice tone="danger">{accept.error}</Notice>}
      {leads.map((lead, index) => (
        <View key={lead.id} style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 4 }}>
          <Row
            avatar={lead.customerFullName}
            title={lead.customerFullName}
            lines={[
              [lead.projectName, lead.unitCode].filter(Boolean).join(' · '),
              isDeveloper && `${lead.brokerageName} · ${lead.brokerDisplayName}`,
              lead.referenceCode,
            ]}
            end={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Pill tone={leadTone(lead.status)} label={t.leadStatuses[lead.status] ?? ''} />
                <Txt look="small" color={colors.slate600}>{formatAgo(lead.submittedAtUtc, locale)}</Txt>
              </View>
            }
            onPress={() => router.push(`/crm/lead/${lead.id}`)}
          />
          {isDeveloper && lead.status === LeadStatus.Pending && can('leads.approve') && (
            <View style={{ flexDirection: 'row', paddingStart: 52, paddingVertical: 8 }}>
              <Button small label={t.developerCrm.actions.accept} accessibilityLabel={`${t.developerCrm.actions.accept}: ${lead.customerFullName}`} busy={accept.busy} onPress={() => accept.run(lead.id)} />
            </View>
          )}
        </View>
      ))}
    </Card>
  );
}

function DealList({ deals, isDeveloper }: { deals: DealSummary[]; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  if (deals.length === 0) return <Empty icon={Handshake} title={isDeveloper ? t.developerCrm.emptyDeals : t.pipeline.emptyDeals} />;
  return (
    <Card style={{ gap: 0 }}>
      {deals.map((deal, index) => (
        <View key={deal.id} style={{ borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line, paddingVertical: 4 }}>
          <Row
            avatar={deal.customerFullName}
            title={deal.customerFullName}
            lines={[formatMoney(deal.dealValue, locale), [deal.projectName, deal.unitCode].filter(Boolean).join(' · '), isDeveloper && deal.brokerageName]}
            end={<Pill tone={dealTone(deal.status)} label={t.dealStatuses[deal.status] ?? ''} />}
            onPress={() => router.push(`/crm/deal/${deal.id}`)}
          />
        </View>
      ))}
    </Card>
  );
}
