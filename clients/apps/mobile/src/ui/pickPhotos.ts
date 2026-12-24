import type { UploadFile } from '@yallabroker/core';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const MOST = 10;
/** Small enough for a phone network, and still sharp on a large screen. */
const QUALITY = 0.7;

/** Photos from the camera or the phone's album. Empty when the user cancels, null without permission. */
export async function pickPhotos(from: 'camera' | 'album'): Promise<UploadFile[] | null> {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return null;
  const options = { mediaTypes: 'images' as const, quality: QUALITY };
  const { assets } = await (from === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true, selectionLimit: MOST }));
  return Promise.all(
    (assets ?? []).slice(0, MOST).map(async (asset, index) => {
      const body = await (await fetch(asset.uri)).blob();
      const type = asset.mimeType ?? (body.type || 'image/jpeg');
      return { uri: Platform.OS === 'web' ? undefined : asset.uri, name: asset.fileName ?? `photo-${index + 1}.jpg`, type, size: body.size, body };
    }),
  );
}
