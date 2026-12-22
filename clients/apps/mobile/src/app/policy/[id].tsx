import { formatDay } from '@yallabroker/core';
import { POLICIES_UPDATED_ON, policies, publicPagesCopy, type PolicyId } from '@yallabroker/core/copy';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { LocaleButton, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const isPolicy = (id: string | undefined): id is PolicyId => id !== undefined && Object.hasOwn(policies, id);

export default function PolicyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const { links, policy: t } = publicPagesCopy[locale];
  if (!isPolicy(id)) return <Redirect href="/help" />;

  const { title, summary, sections } = policies[id][locale];
  return (
    <Screen title={title} subtitle={summary} action={<LocaleButton />}>
      <Txt look="small" color={colors.slate600}>{`${t.updated}: ${formatDay(POLICIES_UPDATED_ON, locale)}`}</Txt>
      <Card>
        {sections.map(({ heading, text = [], items = [] }) => {
          // A sentence that ends with a colon introduces the list, so it goes above it.
          const introduces = text[0]?.endsWith(':') ? 1 : 0;
          return (
            <View key={heading} style={{ gap: 6 }}>
              <Txt look="heading">{heading}</Txt>
              {[...text.slice(0, introduces), ...items.map((item) => `•  ${item}`), ...text.slice(introduces)].map((line) => (
                <Txt key={line} color={colors.slate600}>{line}</Txt>
              ))}
            </View>
          );
        })}
      </Card>
      <Button label={links.contact} onPress={() => router.push('/contact')} />
      <Button variant="glass" label={links.back} onPress={() => router.back()} />
    </Screen>
  );
}
