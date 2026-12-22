import { publicPagesCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { LocaleButton, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

export default function AboutScreen() {
  const { locale } = useLocale();
  const { about: t, links } = publicPagesCopy[locale];
  return (
    <Screen title={t.title} subtitle={t.lead} action={<LocaleButton />}>
      <Card>
        <Txt look="heading">{t.problem.heading}</Txt>
        {t.problem.text.map((line) => (
          <Txt key={line} color={colors.slate600}>{line}</Txt>
        ))}
      </Card>
      {[t.offer, t.values].map(({ heading, items }) => (
        <Card key={heading}>
          <Txt look="heading">{heading}</Txt>
          {items.map(({ title, text }) => (
            <View key={title}>
              <Txt bold>{title}</Txt>
              <Txt color={colors.slate600}>{text}</Txt>
            </View>
          ))}
        </Card>
      ))}
      <Button label={links.contact} onPress={() => router.push('/contact')} />
      <Button variant="glass" label={links.back} onPress={() => router.back()} />
    </Screen>
  );
}
