import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CompanyType,
  crmApi,
  DealStatus,
  formatCurrency,
  formatDate,
  formatMoney,
  LeadReviewDecision,
  LeadStatus,
  type DealSummary,
  type LeadSummary,
} from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type SectionTab = 'leads' | 'deals';

function leadTone(status: number) {
  if (status === LeadStatus.Accepted || status === LeadStatus.Converted) return 'success' as const;
  if (status === LeadStatus.Rejected) return 'danger' as const;
  if (status === LeadStatus.Pending || status === LeadStatus.UpdateRequested) return 'gold' as const;
  return 'neutral' as const;
}

function dealTone(status: number) {
  if (
    status === DealStatus.Accepted ||
    status === DealStatus.Reserved ||
    status === DealStatus.Contracted ||
    status === DealStatus.Sold
  ) {
    return 'success' as const;
  }
  if (status === DealStatus.Lost || status === DealStatus.Rejected) return 'danger' as const;
  if (status === DealStatus.Viewing || status === DealStatus.Negotiation) return 'gold' as const;
  return 'neutral' as const;
}

export default function PipelineTabScreen() {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [section, setSection] = useState<SectionTab>('leads');

  const pipelineQuery = useQuery({
    queryKey: ['mobile', 'crm', 'pipeline'],
    queryFn: () => crmApi.pipeline({ pageSize: 30 }),
    enabled: !isDeveloper,
  });

  const devLeadsQuery = useQuery({
    queryKey: ['mobile', 'crm', 'dev-leads'],
    queryFn: () => crmApi.listLeads({ pageSize: 30 }),
    enabled: isDeveloper,
  });

  const devDealsQuery = useQuery({
    queryKey: ['mobile', 'crm', 'dev-deals'],
    queryFn: () => crmApi.listDeals({ pageSize: 30 }),
    enabled: isDeveloper,
  });

  const quickAccept = useMutation({
    mutationFn: (leadId: string) =>
      crmApi.reviewLead(leadId, { decision: LeadReviewDecision.Accept }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mobile', 'crm'] });
    },
  });

  const renderLeadCard = (lead: LeadSummary) => (
    <Card key={lead.id} style={{ gap: 8 }}>
      <Pressable
        onPress={() => router.push(`/crm/lead/${lead.id}` as never)}
        style={{ gap: 6 }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Txt look="small" bold color={colors.emeraldDeep}>
            {lead.referenceCode}
          </Txt>
          <Pill tone={leadTone(lead.status)} label={t.leadStatuses[lead.status] ?? ''} />
        </View>
        <Txt bold>{lead.customerFullName}</Txt>
        <Txt look="small" color={colors.slate500}>
          {isDeveloper
            ? `${lead.brokerageName} · ${lead.brokerDisplayName}`
            : `${lead.developerName} · ${lead.projectName}`}
        </Txt>
        <Txt look="small" color={colors.slate500}>
          {lead.projectName}
          {lead.unitCode ? ` · ${lead.unitCode}` : ''} · {formatDate(lead.submittedAtUtc, locale)}
        </Txt>
      </Pressable>

      {isDeveloper && lead.status === LeadStatus.Pending && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            small
            label={t.developerCrm.actions.accept}
            busy={quickAccept.isPending}
            onPress={() => quickAccept.mutate(lead.id)}
          />
          <Button
            small
            variant="glass"
            label={locale === 'ar' ? 'فتح التفاصيل' : 'Review'}
            onPress={() => router.push(`/crm/lead/${lead.id}` as never)}
          />
        </View>
      )}
    </Card>
  );

  const renderDealCard = (deal: DealSummary) => (
    <Card key={deal.id} style={{ gap: 6 }}>
      <Pressable
        onPress={() => router.push(`/crm/deal/${deal.id}` as never)}
        style={{ gap: 6 }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Txt look="small" bold color={colors.emeraldDeep}>
            {deal.dealReference}
          </Txt>
          <Pill tone={dealTone(deal.status)} label={t.dealStatuses[deal.status] ?? ''} />
        </View>
        <Txt bold>{deal.customerFullName}</Txt>
        <Txt bold color={colors.emeraldDeep}>
          {formatCurrency(deal.dealValue, deal.currencyCode, locale)}
        </Txt>
        <Txt look="small" color={colors.slate500}>
          {isDeveloper ? `${deal.brokerageName} · ${deal.projectName}` : `${deal.developerName} · ${deal.projectName}`}
          {deal.unitCode ? ` · ${deal.unitCode}` : ''}
        </Txt>
      </Pressable>
    </Card>
  );

  return (
    <Screen
      title={isDeveloper ? t.developerCrm.leadsTitle : t.pipeline.title}
      subtitle={isDeveloper ? t.developerCrm.leadsSubtitle : t.pipeline.subtitle}
      action={<LocaleButton />}
      onRefresh={async () => {
        if (isDeveloper) {
          await Promise.all([devLeadsQuery.refetch(), devDealsQuery.refetch()]);
        } else {
          await pipelineQuery.refetch();
        }
      }}
    >
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {!isDeveloper && (
          <Button
            label={t.pipeline.registerCta}
            onPress={() => router.push('/crm/register-lead' as never)}
          />
        )}
        <Button
          variant="glass"
          label={locale === 'ar' ? 'العمولات والدفعات' : 'Commissions'}
          onPress={() => router.push('/commissions' as never)}
        />
        <Button
          variant="glass"
          label={locale === 'ar' ? 'مركز المعرفة' : 'Knowledge'}
          onPress={() => router.push('/knowledge' as never)}
        />
        <Button
          variant="glass"
          label={locale === 'ar' ? 'التقارير' : 'Reports'}
          onPress={() => router.push('/reports' as never)}
        />
      </View>

      {!isDeveloper && pipelineQuery.data && (
        <Card hero style={{ gap: 10 }}>
          <Txt look="heading" bold color={colors.white}>
            {t.pipeline.title}
          </Txt>
          <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap' }}>
            <View>
              <Txt look="title" bold color={colors.white}>
                {pipelineQuery.data.totalLeads}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.pipeline.kpis.totalLeads}
              </Txt>
            </View>
            <View>
              <Txt look="title" bold color={colors.white}>
                {pipelineQuery.data.activeDeals}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.pipeline.kpis.activeDeals}
              </Txt>
            </View>
            <View>
              <Txt look="title" bold color={colors.white}>
                {formatMoney(pipelineQuery.data.totalSoldValue, locale, true)}
              </Txt>
              <Txt look="small" color={colors.mintTint}>
                {t.pipeline.kpis.soldValue}
              </Txt>
            </View>
          </View>
        </Card>
      )}

      <Choices<SectionTab>
        label={isDeveloper ? t.developerCrm.leadsTitle : t.pipeline.title}
        value={section}
        onChange={setSection}
        options={[
          { value: 'leads', label: isDeveloper ? t.developerCrm.leadsTitle : t.pipeline.tabs.leads },
          { value: 'deals', label: isDeveloper ? t.developerCrm.dealsTitle : t.pipeline.tabs.deals },
        ]}
      />

      {isDeveloper ? (
        section === 'leads' ? (
          <QueryView query={devLeadsQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <Card>
                  <Txt color={colors.slate500}>{t.developerCrm.emptyLeads}</Txt>
                </Card>
              ) : (
                <View style={{ gap: 10 }}>{page.items.map(renderLeadCard)}</View>
              )
            }
          </QueryView>
        ) : (
          <QueryView query={devDealsQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <Card>
                  <Txt color={colors.slate500}>{t.developerCrm.emptyDeals}</Txt>
                </Card>
              ) : (
                <View style={{ gap: 10 }}>{page.items.map(renderDealCard)}</View>
              )
            }
          </QueryView>
        )
      ) : (
        <QueryView query={pipelineQuery}>
          {(data) =>
            section === 'leads' ? (
              data.leads.items.length === 0 ? (
                <Card>
                  <Txt color={colors.slate500}>{t.pipeline.emptyLeads}</Txt>
                </Card>
              ) : (
                <View style={{ gap: 10 }}>{data.leads.items.map(renderLeadCard)}</View>
              )
            ) : data.deals.items.length === 0 ? (
              <Card>
                <Txt color={colors.slate500}>{t.pipeline.emptyDeals}</Txt>
              </Card>
            ) : (
              <View style={{ gap: 10 }}>{data.deals.items.map(renderDealCard)}</View>
            )
          }
        </QueryView>
      )}
    </Screen>
  );
}
