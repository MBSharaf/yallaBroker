import { useQuery } from '@tanstack/react-query';
import { catalog, formatAgo, formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Building2 from 'lucide-react-native/icons/building-2';
import Crown from 'lucide-react-native/icons/crown';
import Megaphone from 'lucide-react-native/icons/megaphone';
import Percent from 'lucide-react-native/icons/percent';
import { View } from 'react-native';
import { UnitStatusPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function OverviewScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const overview = useQuery({ queryKey: [...DEVELOPER_KEY, 'overview'], queryFn: catalog.overview });
  return (
    <Screen title={tr('Overview', 'نظرة عامة')} onRefresh={overview.refetch} refreshing={overview.isRefetching}>
      <QueryView query={overview}>
        {(data) => (
          <>
            <Card hero>
              <Txt color={colors.mintTint}>{t.overview.available}</Txt>
              <Txt look="title" color={colors.white}>{data.units.available}</Txt>
              <Txt look="small" color={colors.mintTint}>{t.overview.availableNote(formatMoney(data.availableValue, locale, true))}</Txt>
            </Card>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Stat label={t.overview.reserved} value={data.units.reserved} note={t.overview.sold(data.units.sold)} />
              <Stat label={t.overview.projects} value={data.projects} note={t.overview.publishedNote(data.publishedProjects)} />
            </View>
            {can('visibility.vip_partners.manage') && (
              <Button variant="glass" icon={Crown} label={t.overview.managePartners} onPress={() => router.push('/partners')} />
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {can('posts.view') && <Button small variant="glass" icon={Megaphone} label={t.posts.title} onPress={() => router.push('/posts')} />}
              {can('units.view') && <Button small variant="glass" icon={Percent} label={t.offers.title} onPress={() => router.push('/offers')} />}
              {can('company.profile.view') && <Button small variant="glass" icon={Building2} label={t.profile.title} onPress={() => router.push('/profile')} />}
            </View>
            <Txt look="heading">{t.overview.recent}</Txt>
            {data.recentChanges.length === 0 && <Txt color={colors.slate600}>{t.overview.noRecent}</Txt>}
            {data.recentChanges.map((change) => (
              <Card key={`${change.projectName}-${change.unitCode}-${change.changedAtUtc}-${change.newStatus ?? change.newPrice}`}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Txt code bold>{change.unitCode}</Txt>
                    <Txt look="small" color={colors.slate600}>{change.projectName} · {formatAgo(change.changedAtUtc, locale)}</Txt>
                  </View>
                  {change.newStatus !== null ? <UnitStatusPill status={change.newStatus} /> : <Txt bold>{formatMoney(change.newPrice ?? 0, locale, true)}</Txt>}
                </View>
              </Card>
            ))}
          </>
        )}
      </QueryView>
    </Screen>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Card>
        <Txt look="small" color={colors.slate600}>{label}</Txt>
        <Txt look="title">{value}</Txt>
        <Txt look="small" color={colors.slate600}>{note}</Txt>
      </Card>
    </View>
  );
}
