import { useQuery } from '@tanstack/react-query';
import { catalog, CompanyStatus, CompanyType, formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useLocale } from '../../session/locale';
import { useCurrentUser, useSession } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

/** WhatsApp Deep Link target (/p/:projectId): redirects signed-in brokerages straight to Marketplace or shows public teaser. */
export default function PublicProjectDeepLinkScreen() {
  const { projectId = '' } = useLocalSearchParams<{ projectId: string }>();
  const { locale } = useLocale();
  const names = catalogCopy[locale];
  const t = names.publicPage;
  const { signedIn } = useSession();
  const user = useCurrentUser();
  const project = useQuery({
    queryKey: ['public-project', projectId],
    queryFn: () => catalog.publicProject(projectId),
    retry: false,
  });

  if (signedIn && user.data?.companyType === CompanyType.Brokerage && user.data.companyStatus === CompanyStatus.Approved) {
    return <Redirect href={`/marketplace/project/${projectId}`} />;
  }

  return (
    <Screen title={project.data?.name ?? names.projects} action={<LocaleButton />}>
      <QueryView query={project}>
        {(data) => (
          <Card>
            <Txt look="small" bold color={colors.emeraldDeep}>{names.projectTypes[data.type]}</Txt>
            <Txt look="heading">{data.name}</Txt>
            <Txt color={colors.slate600}>{t.by} {data.developerName} · {data.district} · {data.city}</Txt>
            {data.fromPrice !== null && (
              <Txt bold color={colors.emeraldDeep}>{t.from} {formatMoney(data.fromPrice, locale)}</Txt>
            )}
            <Txt color={colors.slate600}>{t.join}</Txt>
          </Card>
        )}
      </QueryView>
      <Button label={t.register} onPress={() => router.push('/apply')} />
      <Button variant="glass" label={t.signIn} onPress={() => router.push('/sign-in')} />
    </Screen>
  );
}
