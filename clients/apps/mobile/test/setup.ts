jest.setTimeout(15_000);
// This Reanimated version cannot load in Jest, even through its own mock. Tests need only a plain view.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: { View }, ZoomIn: { duration: () => undefined } };
});
jest.mock('expo-secure-store', () => {
  const memory = new Map<string, string>();
  return {
    getItemAsync: jest.fn((key: string) => Promise.resolve(memory.get(key) ?? null)),
    setItemAsync: jest.fn((key: string, value: string) => Promise.resolve(void memory.set(key, value))),
    deleteItemAsync: jest.fn((key: string) => Promise.resolve(void memory.delete(key))),
  };
});
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: false })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: false })),
  getExpoPushTokenAsync: jest.fn(() => Promise.reject(new Error('no push service in tests'))),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'device-1' }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));
jest.mock('expo-audio', () => ({ RecordingPresets: {}, useAudioRecorder: jest.fn(), useAudioRecorderState: () => ({ durationMillis: 0 }) }));
