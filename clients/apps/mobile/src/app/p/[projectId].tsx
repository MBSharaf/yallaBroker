import { useQuery } from '@tanstack/react-query';
import { catalog, CompanyStatus, CompanyType, formatMoney } from '@yallabroker/core';
import { catalogCopy, marketCopy } from '@yallabroker/core/copy';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Pressable } from 'react-native';
import { Gallery } from '../../market/Gallery';
import { JoinCard } from '../../market/JoinCard';
import { useLocale } from '../../session/locale';
import { useCurrentUser, useSession } from '../../session/session';
import { Card } from '../../ui/Card';
import { Facts } from '../../ui/Facts';
import { Grid } from '../../ui/Grid';
import { Photo } from '../../ui/Photo';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

/** WhatsApp Deep Link target (/p/:projectId): redirects signed-in brokerages straight to Marketplace or shows public teaser. */
export default function PublicProjectDeepLinkScreen() {
  const { projectId = '' } = useLocalSearchParams<{ projectId: string }>();
  const { locale } = useLocale();
  const names = catalogCopy[locale];
  const t = marketCopy[locale];
  const { signedIn } = useSession();
  const user = useCurrentUser();
  const project = useQuery({ queryKey: ['public-project', projectId], queryFn: () => catalog.publicProject(projectId), retry: false });
  if (signedIn && user.data?.companyType === CompanyType.Brokerage && user.data.companyStatus === CompanyStatus.Approved) return <Redirect href={`/marketplace/project/${projectId}`} />;
  return (
    <Screen wide noBack={!signedIn} title={project.data?.name ?? names.projects} subtitle={project.data && `${project.data.developerName} · ${project.data.district} · ${project.data.city}`} action={<LocaleButton />}>
      <QueryView query={project} shape="page">
        {(data) => (
          <>
            <Grid>
              <Card style={{ padding: 12 }}>
                <Gallery photos={data.photos ?? []} label={data.name} />
                <Pill tone="success" label={names.projectTypes[data.type] ?? ''} />
                <Facts items={[...(data.fromPrice === null ? [] : [{ label: t.from, value: formatMoney(data.fromPrice, locale) }]), { label: t.payment, value: t.terms(data.downPaymentPercent ?? null, data.installmentYears ?? null) }]} />
                {data.description && <Txt look="small" color={colors.slate600}>{data.description}</Txt>}
              </Card>
              <JoinCard />
            </Grid>
            {(data.units ?? []).length > 0 && <Txt look="heading">{t.availableNow}</Txt>}
            <Grid>
              {(data.units ?? []).map((unit) => (
                <Pressable key={unit.id} accessibilityRole="button" accessibilityLabel={`${names.open}: ${names.unitTypes[unit.type] ?? ''} ${formatMoney(unit.price, locale)}`} onPress={() => router.push(`/u/${unit.id}`)}>
                  <Card style={{ padding: 12 }}>
                    <Photo url={unit.coverUrl} label={names.unitTypes[unit.type] ?? ''} />
                    <Txt bold>{formatMoney(unit.price, locale)}</Txt>
                    <Txt look="small" color={colors.slate600}>{`${names.unitTypes[unit.type]} · ${unit.areaSqm} ${names.sqm}`}</Txt>
                  </Card>
                </Pressable>
              ))}
            </Grid>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
