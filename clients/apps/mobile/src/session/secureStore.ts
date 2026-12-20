import * as SecureStore from 'expo-secure-store';

/** iOS Keychain and Android Keystore. Tokens must never go to plain storage. */
export const secureStore = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
