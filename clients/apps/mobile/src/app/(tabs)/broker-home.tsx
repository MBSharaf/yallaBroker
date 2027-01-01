import { useQuery, useQueryClient } from '@tanstack/react-query';
import { brokerageApi, formatAgo, formatMoney, marketplace, toMobileDeepLink, type BrokerageOverview } from '@yallabroker/core';
import { activityText, brokerageCopy, clientControlCopy, marketCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Search from 'lucide-react-native/icons/search';
import UserPlus from 'lucide-react-native/icons/user-plus';
import { Pressable, View } from 'react-native';
import { BILLING_KEY, MyPlanCard } from '../../billing/MyPlanCard';
import { ClientsChart } from '../../charts/business';
import { FollowUpList } from '../../control/FollowUps';
import { CRM_KEY, followUpsQuery } from '../../control/queries';
import { NewAnswersCard } from '../../home/NewAnswersCard';
import { MARKET_KEY } from '../../market/useMarket';
import { UpgradeCard } from '../../billing/PlanGate';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Facts } from '../../ui/Facts';
import { Grid } from '../../ui/Grid';
import { Pill } from '../../ui/Pill';
import { Row } from '../../ui/Row';
import { BigFigure, Glass, OnPhoto } from '../../ui/Scene';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const SHOWN = 5;

/** What a broker needs in the morning: reminders, news from developers, and the two quickest actions. */
export default function BrokerHomeTabScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = brokerageCopy[locale];
  const queryClient = useQueryClient();
  const { can, locked } = usePermissions();
  const overview = useQuery({ queryKey: ['brokerage', 'overview'], queryFn: () => brokerageApi.overview() });
  const newest = useQuery({ queryKey: [...MARKET_KEY, 'newest'], queryFn: () => marketplace.projects({ sortBy: 'newest', pageSize: 1 }) }).data?.items[0];
  const mayRegister = can('pipeline.leads.create');
  return (
    <Screen
      wide
      tab="main"
      scene={newest?.coverImageUrl ?? null}
      title={tr('Home', 'الرئيسية')}
      subtitle={overview.data?.companyName}
      onRefresh={() => Promise.all([queryClient.invalidateQueries({ queryKey: ['brokerage'] }), queryClient.invalidateQueries({ queryKey: BILLING_KEY }), queryClient.invalidateQueries({ queryKey: CRM_KEY })])}
      refreshing={overview.isRefetching}
    >
      <QueryView query={overview} shape="photo">
        {(data) => (
          <>
            <OnPhoto>
              {newest && (
                <Pressable accessibilityRole="link" accessibilityLabel={newest.name} onPress={() => router.push(`/marketplace/project/${newest.id}`)}>
                  <Txt look="heading" color={colors.white}>{newest.name}</Txt>
                  <Txt look="small" color="rgba(255, 255, 255, 0.88)">{[newest.district, newest.city].join(locale === 'ar' ? '، ' : ', ')}</Txt>
                  {newest.fromPrice !== null && <BigFigure label={marketCopy[locale].from} value={formatMoney(newest.fromPrice, locale, true)} />}
                </Pressable>
              )}
            </OnPhoto>
            <Glass>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Pill tone="gold" label={data.isPlatformVip ? marketplaceCopy[locale].verifiedVipBadge : t.overview.verifiedBadge} />
                <Pill tone="success" label={t.team.scopeLabels[data.effectiveDataScope] ?? ''} />
              </View>
              <Facts
                items={[
                  { label: t.overview.kpis.projectsDiscovered, value: data.totalProjectsDiscovered },
                  { label: t.overview.kpis.savedItems, value: data.mySavedProjectsCount + data.mySavedUnitsCount },
                  { label: t.overview.kpis.followedDevelopers, value: data.myFollowedDevelopersCount },
                  { label: t.overview.kpis.unreadAlerts, value: data.unreadNotificationsCount },
                ]}
              />
              {mayRegister && <Button variant="warm" icon={UserPlus} label={tr('Register a client', 'سجل عميل')} onPress={() => router.push('/crm/register-lead')} />}
              <Button variant="mint" icon={Search} label={t.overview.quickActions.exploreMarketplace} onPress={() => router.push('/marketplace')} />
            </Glass>
            <Grid>
              <NewAnswersCard />
              <Reminders />
              <ClientsChart />
              <MyPlanCard />
              <News data={data} />
              <Developers data={data} />
              {data.teamSummary && <TeamCard summary={data.teamSummary} />}
              {can('team.activity.view') && locked('team_supervision') && <UpgradeCard feature="team_supervision" />}
              <Activity data={data} />
            </Grid>
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Hidden while nothing is planned. */
function Reminders() {
  const { locale } = useLocale();
  const { data } = useQuery(followUpsQuery());
  const open = Array.isArray(data) ? data.filter((item) => !item.doneAtUtc) : [];
  if (open.length === 0) return null;
  return (
    <Card>
      <Txt look="heading">{clientControlCopy[locale].myFollowUps}</Txt>
      <FollowUpList items={open.slice(0, SHOWN)} withClient />
    </Card>
  );
}

function News({ data }: { data: BrokerageOverview }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].overview;
  const isArabic = locale === 'ar';
  return (
    <Card style={{ gap: 4 }}>
      <Txt look="heading">{t.sections.latestNotifications}</Txt>
      {data.latestNotifications.length === 0 && <Txt look="small" color={colors.slate600}>{t.empty.notifications}</Txt>}
      {data.latestNotifications.slice(0, SHOWN).map((item) => (
        <Row key={item.id} title={isArabic ? item.titleAr : item.titleEn} lines={[isArabic ? item.bodyAr : item.bodyEn]} onPress={() => router.push(toMobileDeepLink(item.deepLink) as never)} />
      ))}
    </Card>
  );
}

function Developers({ data }: { data: BrokerageOverview }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].overview;
  return (
    <Card style={{ gap: 4 }}>
      <Txt look="heading">{t.sections.followedDevelopers}</Txt>
      {data.followedDevelopers.length === 0 && <Txt look="small" color={colors.slate600}>{t.empty.followed}</Txt>}
      {data.followedDevelopers.slice(0, SHOWN).map((developer) => (
        <Row key={developer.developerId} avatar={developer.developerName} title={developer.developerName} lines={[]} onPress={() => router.push(`/marketplace/developer/${developer.developerId}`)} />
      ))}
    </Card>
  );
}

function TeamCard({ summary }: { summary: NonNullable<BrokerageOverview['teamSummary']> }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale];
  return (
    <Card>
      <Txt look="heading">{t.overview.sections.teamSupervision}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Pill label={t.team.scopedMembers(summary.scopedMembersCount)} />
        <Pill tone="success" label={t.team.last7DaysActions(summary.recentActivitiesLast7Days)} />
      </View>
      {summary.members.slice(0, SHOWN).map((member) => (
        <View key={member.userId} style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
          <Txt bold>{member.fullName} · {member.teamName ?? t.team.unassignedTeam}</Txt>
          <Txt look="small" color={colors.slate600}>
            {[`${t.team.columns.follows}: ${member.followedDevelopersCount}`, `${t.team.columns.saved}: ${member.savedProjectsCount + member.savedUnitsCount}`, `${t.team.columns.actions7d}: ${member.recentActivityCount}`].join(' · ')}
          </Txt>
        </View>
      ))}
    </Card>
  );
}

function Activity({ data }: { data: BrokerageOverview }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].overview;
  return (
    <Card>
      <Txt look="heading">{t.sections.myRecentActivity}</Txt>
      {data.myRecentActivity.length === 0 && <Txt look="small" color={colors.slate600}>{t.empty.activity}</Txt>}
      {data.myRecentActivity.slice(0, SHOWN).map((item) => (
        <View key={item.id}>
          <Txt look="small">{activityText(item.summary, locale)}</Txt>
          <Txt look="small" color={colors.slate600}>{formatAgo(item.occurredAtUtc, locale)}</Txt>
        </View>
      ))}
    </Card>
  );
}
