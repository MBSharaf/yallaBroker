import { useQuery, useQueryClient } from '@tanstack/react-query';
import { brokerageApi, formatDate, toMobileDeepLink } from '@yallabroker/core';
import { brokerageCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function BrokerHomeTabScreen() {
  const { locale } = useLocale();
  const t = brokerageCopy[locale];
  const mkt = marketplaceCopy[locale];
  const queryClient = useQueryClient();

  const overview = useQuery({
    queryKey: ['brokerage', 'overview'],
    queryFn: () => brokerageApi.overview(),
  });

  return (
    <Screen
      title={locale === 'ar' ? 'مكتبي العقاري' : 'Broker Home'}
      subtitle={overview.data?.companyName ?? t.overview.verifiedBadge}
      action={<LocaleButton />}
      onRefresh={() => queryClient.invalidateQueries({ queryKey: ['brokerage'] })}
      refreshing={overview.isRefetching}
    >
      <QueryView query={overview}>
        {(data) => {
          const savedCount = data.mySavedProjectsCount + data.mySavedUnitsCount;
          return (
            <>
              <Card hero>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Pill tone="gold" label={data.isPlatformVip ? mkt.verifiedVipBadge : t.overview.verifiedBadge} />
                  <Pill label={t.team.scopeLabels[data.effectiveDataScope] ?? ''} />
                </View>
                <Txt look="heading" color={colors.white}>{data.companyName}</Txt>
                <Txt look="small" color={colors.mintTint}>{t.overview.heroSubtitle}</Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Button small variant="glass" label={t.overview.quickActions.exploreMarketplace} onPress={() => router.push('/marketplace')} />
                  <Button small variant="glass" label={t.overview.quickActions.companyProfile} onPress={() => router.push('/brokerage/profile')} />
                </View>
              </Card>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Card style={{ flex: 1, minWidth: 140 }}>
                  <Txt look="small" color={colors.slate600}>{t.overview.kpis.followedDevelopers}</Txt>
                  <Txt look="heading" color={colors.emeraldDeep}>{String(data.myFollowedDevelopersCount)}</Txt>
                </Card>
                <Card style={{ flex: 1, minWidth: 140 }}>
                  <Txt look="small" color={colors.slate600}>{t.overview.kpis.projectsDiscovered}</Txt>
                  <Txt look="heading" color={colors.emeraldDeep}>{String(data.totalProjectsDiscovered)}</Txt>
                </Card>
                <Card style={{ flex: 1, minWidth: 140 }}>
                  <Txt look="small" color={colors.slate600}>{t.overview.kpis.savedItems}</Txt>
                  <Txt look="heading" color={colors.emeraldDeep}>{String(savedCount)}</Txt>
                </Card>
                <Card style={{ flex: 1, minWidth: 140 }}>
                  <Txt look="small" color={colors.slate600}>{t.overview.kpis.unreadAlerts}</Txt>
                  <Txt look="heading" color={colors.emeraldDeep}>{String(data.unreadNotificationsCount)}</Txt>
                </Card>
              </View>

              <Txt look="heading">{t.overview.sections.followedDevelopers}</Txt>
              {data.followedDevelopers.length === 0 ? (
                <Card><Txt color={colors.slate600}>{t.overview.empty.followed}</Txt></Card>
              ) : (
                data.followedDevelopers.map((dev) => (
                  <Card key={dev.developerId}>
                    <Txt bold>{dev.developerName}</Txt>
                    <Button
                      small
                      variant="glass"
                      label={mkt.actions.viewDeveloper}
                      onPress={() => router.push(`/marketplace/developer/${dev.developerId}`)}
                    />
                  </Card>
                ))
              )}

              <Txt look="heading">{t.overview.sections.latestNotifications}</Txt>
              {data.latestNotifications.length === 0 ? (
                <Card><Txt color={colors.slate600}>{t.overview.empty.notifications}</Txt></Card>
              ) : (
                data.latestNotifications.map((item) => (
                  <Card key={item.id}>
                    <Txt bold>{locale === 'ar' ? item.titleAr : item.titleEn}</Txt>
                    <Txt look="small" color={colors.slate600}>{locale === 'ar' ? item.bodyAr : item.bodyEn}</Txt>
                    <Button
                      small
                      variant="glass"
                      label={mkt.actions.viewProject}
                      onPress={() => router.push(toMobileDeepLink(item.deepLink) as never)}
                    />
                  </Card>
                ))
              )}

              {data.teamSummary && (
                <>
                  <Txt look="heading">{t.overview.sections.teamSupervision}</Txt>
                  <Card>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      <Pill tone="success" label={t.team.scopeLabels[data.teamSummary.appliedDataScope] ?? ''} />
                      <Pill label={t.team.scopedMembers(data.teamSummary.scopedMembersCount)} />
                      <Pill label={t.team.last7DaysActions(data.teamSummary.recentActivitiesLast7Days)} />
                    </View>
                    {data.teamSummary.members.slice(0, 5).map((member) => (
                      <View key={member.userId} style={{ paddingTop: 8 }}>
                        <Txt bold>{member.fullName} · {member.teamName ?? t.team.unassignedTeam}</Txt>
                        <Txt look="small" color={colors.slate600}>
                          {t.team.columns.follows}: {member.followedDevelopersCount} · {t.team.columns.saved}: {member.savedProjectsCount + member.savedUnitsCount} · {t.team.columns.actions7d}: {member.recentActivityCount}
                        </Txt>
                      </View>
                    ))}
                  </Card>
                </>
              )}

              <Txt look="heading">{t.overview.sections.myRecentActivity}</Txt>
              {data.myRecentActivity.length === 0 ? (
                <Card><Txt color={colors.slate600}>{t.overview.empty.activity}</Txt></Card>
              ) : (
                data.myRecentActivity.slice(0, 6).map((act) => (
                  <Card key={act.id}>
                    <Txt>{act.summary}</Txt>
                    <Txt look="small" color={colors.slate500}>{formatDate(act.occurredAtUtc, locale)}</Txt>
                  </Card>
                ))
              )}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
