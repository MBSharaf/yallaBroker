import { useQuery } from '@tanstack/react-query';
import {
  adminBoostPush,
  formatDate,
  paidCampaignExtras,
  platformAdminApi,
  SponsoredCampaignStatus,
} from '@yallabroker/core';
import { notificationsCopy, platformAdminCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Notice, Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

type Section = 'campaigns' | 'system';

/**
 * Mobile Admin Lite — Launch Boost Emergency Controls, Live Impressions/Clicks/CTR,
 * Anti-Spam Daily Quota, System Health & Recent Immutable Audit Logs.
 */
export default function AdminBoostTabScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const pt = platformAdminCopy[locale];
  const boostCopy = notificationsCopy[locale].adminBoost;
  const { can } = usePermissions();
  const [section, setSection] = useState<Section>('campaigns');

  const campaigns = useQuery({
    queryKey: ['admin', 'campaigns', 'mobile'],
    queryFn: () => platformAdminApi.campaigns({ pageSize: 20 }),
    enabled: can('platform.campaigns.view'),
  });

  const quota = useQuery({
    queryKey: ['notifications', 'admin-boost-quota'],
    queryFn: () => adminBoostPush.quota(),
    enabled: can('platform.campaigns.view'),
  });

  const health = useQuery({
    queryKey: ['admin', 'system', 'health'],
    queryFn: () => platformAdminApi.systemHealth(),
    enabled: section === 'system' && can('platform.jobs.view'),
  });

  const audits = useQuery({
    queryKey: ['admin', 'system', 'audit-logs', 'mobile'],
    queryFn: () => platformAdminApi.auditLogs({ pageSize: 15 }),
    enabled: section === 'system' && can('platform.audit.view'),
  });

  const toggleStatus = useAction(
    ({ id, status }: { id: string; status: number }) =>
      platformAdminApi.updateCampaignStatus(id, status),
    {
      refresh: [['admin', 'campaigns', 'mobile'], ['admin', 'analytics', 'overview']],
    },
  );

  const sendPush = useAction(
    (campaignId: string) =>
      adminBoostPush.dispatch(campaignId, {
        targetCommunityId: null,
        customHeadlineEn: null,
        customHeadlineAr: null,
      }),
    {
      refresh: [['notifications', 'admin-boost-quota']],
    },
  );

  const onRefresh = async () => {
    const tasks: Promise<unknown>[] = [campaigns.refetch(), quota.refetch()];
    if (section === 'system') {
      tasks.push(health.refetch(), audits.refetch());
    }
    await Promise.all(tasks);
  };

  return (
    <Screen
      title={tr('Launch Boost & Ops', 'الحملات والنظام')}
      onRefresh={onRefresh}
      refreshing={campaigns.isRefetching || health.isRefetching}
    >
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          small
          variant={section === 'campaigns' ? 'primary' : 'glass'}
          label={tr('Campaigns', 'الحملات')}
          onPress={() => setSection('campaigns')}
        />
        <Button
          small
          variant={section === 'system' ? 'primary' : 'glass'}
          label={tr('Health & Audit', 'النظام والتدقيق')}
          onPress={() => setSection('system')}
        />
      </View>

      {(toggleStatus.error || sendPush.error) && (
        <Notice tone="danger">{String(toggleStatus.error ?? sendPush.error ?? '')}</Notice>
      )}

      {section === 'campaigns' && (
        <>
          {quota.data && (
            <Card>
              <Txt bold>{boostCopy.title}</Txt>
              <Pill
                tone={quota.data.remainingToday > 0 ? 'success' : 'gold'}
                label={boostCopy.quotaSummary(
                  quota.data.usedToday,
                  quota.data.dailyLimit,
                  quota.data.remainingToday,
                )}
              />
            </Card>
          )}

          <QueryView query={campaigns}>
            {({ items }) =>
              items.length === 0 ? (
                <Card>
                  <Txt color={colors.slate600}>{pt.campaigns.empty}</Txt>
                </Card>
              ) : (
                items.map((c) => {
                  const ctr =
                    c.ctrPercent ??
                    (c.totalImpressions > 0
                      ? Math.round((c.totalClicks * 10000) / c.totalImpressions) / 100
                      : 0);
                  const paidExtras = paidCampaignExtras(c, pt.campaigns);
                  return (
                    <Card key={c.id}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <Txt bold>{c.projectName ?? c.targetId.slice(0, 8)}</Txt>
                        <Pill
                          tone={c.status === SponsoredCampaignStatus.Active ? 'success' : 'gold'}
                          label={pt.campaigns.status[c.status] ?? String(c.status)}
                        />
                      </View>
                      <Txt look="small" color={colors.slate600}>
                        {c.developerName ?? ''} · {locale === 'ar' ? c.badgeLabelAr : c.badgeLabelEn}
                      </Txt>
                      <View style={{ flexDirection: 'row', gap: 12 }}>
                        <Txt look="small" bold>
                          {pt.campaigns.impressions}: {c.totalImpressions}
                        </Txt>
                        <Txt look="small" bold>
                          {pt.campaigns.clicks}: {c.totalClicks}
                        </Txt>
                        <Txt look="small" bold color={colors.emeraldDeep}>
                          {pt.campaigns.ctr}: {ctr.toFixed(2)}%
                        </Txt>
                      </View>
                      {paidExtras !== '' && (
                        <Txt look="small" color={colors.slate600}>
                          {pt.campaigns.paidByCustomer}: {paidExtras}
                        </Txt>
                      )}

                      {can('platform.campaigns.activate_stop') &&
                        c.status !== SponsoredCampaignStatus.Ended && (
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            {c.status === SponsoredCampaignStatus.Active ? (
                              <>
                                <Button
                                  small
                                  variant="glass"
                                  label={pt.campaigns.pause}
                                  busy={toggleStatus.busy}
                                  onPress={() =>
                                    toggleStatus.run({ id: c.id, status: SponsoredCampaignStatus.Paused })
                                  }
                                />
                                <Button
                                  small
                                  label={pt.campaigns.sendPush}
                                  busy={sendPush.busy}
                                  onPress={() => sendPush.run(c.id)}
                                />
                              </>
                            ) : (
                              <Button
                                small
                                label={pt.campaigns.activate}
                                busy={toggleStatus.busy}
                                onPress={() =>
                                  toggleStatus.run({ id: c.id, status: SponsoredCampaignStatus.Active })
                                }
                              />
                            )}
                            <Button
                              small
                              variant="danger"
                              label={pt.campaigns.end}
                              busy={toggleStatus.busy}
                              onPress={() =>
                                toggleStatus.run({ id: c.id, status: SponsoredCampaignStatus.Ended })
                              }
                            />
                          </View>
                        )}
                    </Card>
                  );
                })
              )
            }
          </QueryView>
        </>
      )}

      {section === 'system' && (
        <>
          <QueryView query={health}>
            {(h) => (
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt bold>{pt.system.healthTitle}</Txt>
                  <Pill
                    tone={h.overallStatus === 'Healthy' ? 'success' : 'gold'}
                    label={h.overallStatus}
                  />
                </View>
                <Txt look="small" color={colors.slate600}>
                  {h.databaseProvider} · {h.storageProvider}
                </Txt>
                <Txt look="small" color={colors.slate600}>
                  DLQ: {h.failedWebhooksDlqCount} · Outbox Failed: {h.failedOutboxMessages + h.deadLetterOutboxMessages}
                </Txt>
              </Card>
            )}
          </QueryView>

          <QueryView query={audits}>
            {({ items }) => (
              <Card>
                <Txt bold>{pt.system.auditTitle}</Txt>
                {items.length === 0 ? (
                  <Txt look="small" color={colors.slate600}>{pt.system.noAudits}</Txt>
                ) : (
                  items.slice(0, 10).map((row) => (
                    <View key={row.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.glassBorder }}>
                      <Txt look="small" bold>{row.action}</Txt>
                      <Txt look="small" color={colors.slate600}>
                        {row.entityType} · {formatDate(row.timestampUtc, locale)}
                      </Txt>
                    </View>
                  ))
                )}
              </Card>
            )}
          </QueryView>
        </>
      )}
    </Screen>
  );
}
