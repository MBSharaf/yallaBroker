import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useLocale } from '../session/locale';
import { useSession } from '../session/session';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Txt } from '../ui/Txt';

/** Contacting the developer needs a registered brokerage. */
export function JoinCard() {
  const { locale } = useLocale();
  const t = catalogCopy[locale].publicPage;
  const { signedIn } = useSession();
  if (signedIn) return null;
  return (
    <Card hero>
      <Txt>{t.join}</Txt>
      <Button variant="mint" label={t.register} onPress={() => router.push('/apply')} />
      <Button variant="glass" label={t.signIn} onPress={() => router.push('/sign-in')} />
    </Card>
  );
}
