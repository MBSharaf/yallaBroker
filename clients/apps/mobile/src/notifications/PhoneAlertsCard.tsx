import { useQuery } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { Linking } from 'react-native';
import { useLocale } from '../session/locale';
import { turnOnPush, type PushState } from '../session/pushDevice';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { PHONE_ALERTS_KEY, phoneAlertsQuery } from './queries';

/** Whether this phone gets notifications, and the one button that can change it. */
export function PhoneAlertsCard() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale].phone;
  const phone = useQuery(phoneAlertsQuery);
  const turnOn = useAction(() => turnOnPush(locale), { refresh: [PHONE_ALERTS_KEY] });
  const status = phone.data ?? { state: 'off', failure: null };
  const { state, failure } = status;
  const problem: Partial<Record<PushState, string>> = { refused: t.refused, blocked: t.blocked, failed: t.failed };
  const text = turnOn.error ?? (phone.isError ? errorMessage(phone.error, locale) : problem[state]);

  if (state === 'unavailable') return <Card><Txt look="small" color={colors.slate600}>{t.unavailable}</Txt></Card>;
  return (
    <Card>
      {state === 'blocked' ? (
        <Button small label={t.openSettings} onPress={() => void Linking.openSettings()} />
      ) : (
        <Button
          small
          variant={state === 'on' ? 'primary' : 'glass'}
          label={state === 'on' ? t.on : state === 'failed' ? t.retry : t.turnOn}
          busy={turnOn.busy || phone.isPending}
          onPress={() => turnOn.run()}
        />
      )}
      {text && <Txt accessibilityRole="alert" look="small" color={colors.danger}>{text}</Txt>}
      {failure && <Txt code look="small" color={colors.slate500}>{failure}</Txt>}
    </Card>
  );
}
