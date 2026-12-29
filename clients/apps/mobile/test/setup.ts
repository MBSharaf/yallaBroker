jest.setTimeout(15_000);
// This Reanimated version cannot load in Jest, even through its own mock. Tests need only a plain view.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const shared = (first: unknown) => {
    let value = first;
    return { get: () => value, set: (next: unknown) => void (value = next) };
  };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    Easing: {},
    useSharedValue: shared,
    useAnimatedProps: (build: () => object) => build(),
    useAnimatedStyle: (build: () => object) => build(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
    ZoomIn: { duration: () => undefined }, cubicBezier: () => 'ease', useReducedMotion: () => true };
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
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'device-1' }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));
jest.mock('expo-audio', () => ({ RecordingPresets: {}, useAudioRecorder: jest.fn(), useAudioRecorderState: () => ({ durationMillis: 0 }) }));
