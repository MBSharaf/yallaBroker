import { useQuery } from '@tanstack/react-query';
import { notificationsApi, type NotificationPreference, type UpdateNotificationPreferenceItem } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Pill';
import { QueryView } from '../ui/Screen';
import { Txt } from '../ui/Txt';
import { PhoneAlertsCard } from './PhoneAlertsCard';
import { NOTIFICATIONS_KEY } from './queries';

const PREFERENCES_KEY = [...NOTIFICATIONS_KEY, 'preferences'];
const CHANNELS = [
  { field: 'inAppEnabled', word: 'inApp' },
  { field: 'pushEnabled', word: 'push' },
] as const;

const payloadOf = ({ notificationType, inAppEnabled, pushEnabled, emailEnabled }: NotificationPreference): UpdateNotificationPreferenceItem => ({
  notificationType,
  inAppEnabled,
  pushEnabled,
  emailEnabled,
});

/** This phone, and which kinds of news may reach it. */
export function AlertSettings() {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const preferences = useQuery({ queryKey: PREFERENCES_KEY, queryFn: () => notificationsApi.preferences() });
  const [changed, setChanged] = useState<Record<number, UpdateNotificationPreferenceItem>>({});
  const save = useAction((items: UpdateNotificationPreferenceItem[]) => notificationsApi.updatePreferences(items), {
    refresh: [PREFERENCES_KEY],
    onDone: () => setChanged({}),
  });
  return (
    <>
      <PhoneAlertsCard />
      <QueryView query={preferences}>
        {(items) => (
          <View style={{ gap: 10 }}>
            {items.map((item) => {
              const now = changed[item.notificationType] ?? payloadOf(item);
              const name = locale === 'ar' ? item.labelAr : item.labelEn;
              return (
                <Card key={item.notificationType}>
                  <Txt bold>{name}</Txt>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {CHANNELS.map(({ field, word }) => {
                      const label = `${t.channels[word]}: ${now[field] ? t.states.on : t.states.off}`;
                      return (
                        <Button
                          key={field}
                          small
                          selected={now[field]}
                          variant={now[field] ? 'primary' : 'glass'}
                          label={label}
                          accessibilityLabel={`${name}, ${label}`}
                          onPress={() => setChanged((all) => ({ ...all, [item.notificationType]: { ...now, [field]: !now[field] } }))}
                        />
                      );
                    })}
                  </View>
                </Card>
              );
            })}
            {save.error && <Notice tone="danger">{save.error}</Notice>}
            <Button
              label={save.busy ? t.actions.saving : t.actions.savePreferences}
              busy={save.busy}
              onPress={() => save.run(items.map((item) => changed[item.notificationType] ?? payloadOf(item)))}
            />
          </View>
        )}
      </QueryView>
    </>
  );
}
