import type { UploadFile } from '@yallabroker/core';
import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

/** Opens the phone's file picker. Returns undefined when the user cancels. */
export async function pickDocument(mimeTypes: string): Promise<UploadFile | undefined> {
  const result = await DocumentPicker.getDocumentAsync({
    type: mimeTypes.split(',').map((type) => type.trim()),
    copyToCacheDirectory: true,
  });
  const asset = result.assets?.[0];
  if (!asset) return undefined;
  const body = await (await fetch(asset.uri)).blob();
  return {
    uri: Platform.OS === 'web' ? undefined : asset.uri,
    name: asset.name,
    type: asset.mimeType ?? body.type,
    size: asset.size ?? body.size,
    body,
  };
}
