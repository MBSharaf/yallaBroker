import { POLICY_IDS, publicPagesCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useLocale } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { LocaleButton, Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';

export default function HelpScreen() {
  const { locale } = useLocale();
  const t = publicPagesCopy[locale].links;
  return (
    <Screen title={t.help} action={<LocaleButton />}>
      <Card>
        <Button label={t.contact} onPress={() => router.push('/contact')} />
        <Button variant="glass" label={t.about} onPress={() => router.push('/about')} />
      </Card>
      <Card>
        <Txt look="heading">{t.policies}</Txt>
        {POLICY_IDS.map((id) => (
          <Button
            key={id}
            variant="glass"
            label={t.policy[id]}
            onPress={() => router.push({ pathname: '/policy/[id]', params: { id } })}
          />
        ))}
      </Card>
      <Button variant="glass" label={t.back} onPress={() => router.back()} />
    </Screen>
  );
}
