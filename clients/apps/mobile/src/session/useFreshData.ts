import { focusManager, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useReconnect } from './useReconnect';

/**
 * A browser reloads old data when its window is opened again. A phone app has no such moment, and its tabs stay
 * loaded, so this does the same when the person comes back to the app, moves to another screen, or is online again.
 */
export function useFreshData() {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  useReconnect();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    void queryClient.refetchQueries({ type: 'active', stale: true });
  }, [pathname, queryClient]);
}
