import { useQuery, useQueryClient } from '@tanstack/react-query';
import { catalog, formatAgo, formatMoney, ProjectStatus } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import FileSpreadsheet from 'lucide-react-native/icons/file-spreadsheet';
import { View } from 'react-native';
import { BILLING_KEY, MyPlanCard } from '../../billing/MyPlanCard';
import { UnitsChart } from '../../charts/business';
import { APPROVALS_KEY, CRM_KEY } from '../../control/queries';
import { UnitStatusPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { WaitingCard } from '../../home/WaitingCard';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Facts } from '../../ui/Facts';
import { Grid } from '../../ui/Grid';
import { BigFigure, Glass, OnPhoto } from '../../ui/Scene';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const SHOWN = 8;

/** The developer's morning: what waits for an answer, what is left to sell, and the last changes. */
export default function OverviewScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = catalogCopy[locale];
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const cover = useQuery({ queryKey: [...DEVELOPER_KEY, 'projects'], queryFn: catalog.projects, enabled: can('projects.view') }).data?.find((project) => project.coverImageUrl)?.coverImageUrl ?? null;
  const overview = useQuery({ queryKey: [...DEVELOPER_KEY, 'overview'], queryFn: catalog.overview });
  return (
    <Screen wide tab="main" scene={cover} title={tr('Home', 'الرئيسية')} onRefresh={() => Promise.all([overview.refetch(), queryClient.invalidateQueries({ queryKey: CRM_KEY }), queryClient.invalidateQueries({ queryKey: APPROVALS_KEY }), queryClient.invalidateQueries({ queryKey: BILLING_KEY })])} refreshing={overview.isRefetching}>
      <QueryView query={overview} shape="photo">
        {(data) => (
          <>
            <OnPhoto>
              <BigFigure label={t.overview.available} value={data.units.available} />
              <Txt color={colors.white}>{t.overview.availableNote(formatMoney(data.availableValue, locale, true))}</Txt>
            </OnPhoto>
            <Glass>
              <Facts
                items={[
                  { label: t.overview.projects, value: data.projects },
                  { label: t.projectStatus[ProjectStatus.Published] ?? '', value: data.publishedProjects },
                ]}
              />
              {can('units.import_ai') && <Button variant="mint" icon={FileSpreadsheet} label={t.import.button} onPress={() => router.push('/projects')} />}
            </Glass>
            <Grid>
              <WaitingCard />
              <UnitsChart units={data.units} />
              <MyPlanCard />
              <Card style={{ gap: 4 }}>
                <Txt look="heading">{t.overview.recent}</Txt>
                {data.recentChanges.length === 0 && <Txt look="small" color={colors.slate600}>{t.overview.noRecent}</Txt>}
                {data.recentChanges.slice(0, SHOWN).map((change) => (
                  <View key={`${change.projectName}-${change.unitCode}-${change.changedAtUtc}-${change.newStatus ?? change.newPrice}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Txt code bold>{change.unitCode}</Txt>
                      <Txt look="small" color={colors.slate600}>{change.projectName} · {formatAgo(change.changedAtUtc, locale)}</Txt>
                    </View>
                    {change.newStatus !== null ? <UnitStatusPill status={change.newStatus} /> : <Txt look="small" bold>{formatMoney(change.newPrice ?? 0, locale, true)}</Txt>}
                  </View>
                ))}
              </Card>
            </Grid>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
