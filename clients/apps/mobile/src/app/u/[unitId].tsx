import { useQuery } from '@tanstack/react-query';
import { catalog, CompanyStatus, CompanyType, formatMoney } from '@yallabroker/core';
import { catalogCopy, marketCopy } from '@yallabroker/core/copy';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { JoinCard } from '../../market/JoinCard';
import { Gallery } from '../../market/Gallery';
import { useLocale } from '../../session/locale';
import { useCurrentUser, useSession } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Facts } from '../../ui/Facts';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

/** The link of one unit (/u/:unitId). An approved brokerage goes on to the unit in the market, everyone else sees the open facts. */
export default function PublicUnitScreen() {
  const { unitId = '' } = useLocalSearchParams<{ unitId: string }>();
  const { locale } = useLocale();
  const names = catalogCopy[locale];
  const t = marketCopy[locale];
  const { signedIn } = useSession();
  const user = useCurrentUser();
  const unit = useQuery({ queryKey: ['public-unit', unitId], queryFn: () => catalog.publicUnit(unitId), retry: false });
  if (signedIn && user.data?.companyType === CompanyType.Brokerage && user.data.companyStatus === CompanyStatus.Approved) return <Redirect href={`/marketplace/unit/${unitId}`} />;
  return (
    <Screen noBack={!signedIn} title={unit.data?.projectName ?? names.unit} subtitle={unit.data && `${unit.data.developerName} · ${unit.data.district} · ${unit.data.city}`} action={<LocaleButton />}>
      <QueryView query={unit} shape="page">
        {(data) => (
          <Card style={{ padding: 12 }}>
            <Gallery photos={data.photos} label={data.projectName} />
            <Pill tone="success" label={`${names.unitTypes[data.type]} · ${names.unitStatus[data.status]}`} />
            <Txt look="title" accessibilityRole="text">{formatMoney(data.price, locale)}</Txt>
            <Facts
              items={[
                { label: t.facts.area, value: `${data.areaSqm} ${names.sqm}` },
                ...(data.bedrooms === null ? [] : [{ label: t.facts.rooms, value: data.bedrooms }]),
                ...(data.floor ? [{ label: t.facts.floor, value: data.floor }] : []),
                ...(data.downPayment === null ? [] : [{ label: t.down, value: formatMoney(data.downPayment, locale, true) }]),
                ...(data.installmentYears === null ? [] : [{ label: t.payment, value: t.terms(null, data.installmentYears) }]),
              ]}
            />
            {data.description && <Txt look="small" color={colors.slate600}>{data.description}</Txt>}
            <Button variant="glass" label={names.publicPage.allUnits} onPress={() => router.push(`/p/${data.projectId}`)} />
          </Card>
        )}
      </QueryView>
      <JoinCard />
    </Screen>
  );
}
