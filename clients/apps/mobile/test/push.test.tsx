import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { notificationsApi } from '@yallabroker/core';
import { registerMobilePushDevice, updatePushLanguage } from '../src/session/pushDevice';

const register = jest.spyOn(notificationsApi, 'registerDevice').mockResolvedValue(undefined as never);
const permission = (granted: boolean) => ({ granted }) as Notifications.NotificationPermissionsStatus;
const setProjectId = (projectId?: string) => {
  if (!Constants.expoConfig) throw new Error('app.json was not loaded');
  Constants.expoConfig.extra = projectId ? { eas: { projectId } } : {};
};

beforeEach(() => register.mockClear());

it('registers nothing when the build has no EAS project ID', async () => {
  setProjectId();
  await expect(registerMobilePushDevice('ar')).resolves.toBe('unavailable');
  expect(register).not.toHaveBeenCalled();
});

it('registers nothing when the user refuses notifications', async () => {
  setProjectId('project-1');
  await expect(registerMobilePushDevice('ar')).resolves.toBe('denied');
  expect(register).not.toHaveBeenCalled();
});

it('fails visibly and registers nothing when Expo gives no token', async () => {
  setProjectId('project-1');
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValueOnce(permission(true));
  await expect(registerMobilePushDevice('ar')).rejects.toThrow('no push service in tests');
  expect(register).not.toHaveBeenCalled();
});

it('sends the token that Expo issued', async () => {
  setProjectId('project-1');
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValueOnce(permission(true));
  jest.mocked(Notifications.getExpoPushTokenAsync).mockResolvedValueOnce({ type: 'expo', data: 'ExponentPushToken[real]' });
  await expect(registerMobilePushDevice('ar')).resolves.toBe('registered');
  expect(Notifications.getExpoPushTokenAsync).toHaveBeenLastCalledWith({ projectId: 'project-1' });
  expect(register).toHaveBeenCalledWith(expect.objectContaining({ token: 'ExponentPushToken[real]', language: 'ar' }));
});

it('changes the language of a phone that already gets notifications', async () => {
  await updatePushLanguage('en');
  expect(register).toHaveBeenCalledWith(expect.objectContaining({ token: 'ExponentPushToken[real]', language: 'en' }));
});
