import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useLocale } from '../session/locale';
import { preparePushChannel, readPushState, syncPushDevice } from '../session/pushDevice';
import { PHONE_ALERTS_KEY } from './queries';

/**
 * Keeps this phone registered while somebody is signed in: at every start, after a sign-in, in the language of the app,
 * when the phone gets a new token, and on the way back from the phone's settings.
 */
export function usePushDevice(signedIn: boolean) {
  const { locale } = useLocale();
  const queryClient = useQueryClient();

  useEffect(() => {
    void preparePushChannel(locale).catch(() => undefined);
  }, [locale]);

  useEffect(() => {
    if (!signedIn || Platform.OS === 'web') return;
    const keep = async (changed?: Notifications.DevicePushToken) => {
      await syncPushDevice(locale, changed);
      await queryClient.invalidateQueries({ queryKey: PHONE_ALERTS_KEY });
    };
    const comeBack = async () => {
      const { state } = await readPushState();
      if (state === 'off' || state === 'failed') await keep();
      else await queryClient.invalidateQueries({ queryKey: PHONE_ALERTS_KEY });
    };
    void keep().catch(() => undefined);
    const token = Notifications.addPushTokenListener((changed) => void keep(changed).catch(() => undefined));
    const app = AppState.addEventListener('change', (status) => {
      if (status === 'active') void comeBack().catch(() => undefined);
    });
    return () => {
      token.remove();
      app.remove();
    };
  }, [signedIn, locale, queryClient]);
}
