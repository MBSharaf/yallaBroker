import { resolveUrl, type ChatAttachment } from '@yallabroker/core';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useTr } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { PhotoViewer } from './PhotoViewer';
import { RetryButton } from './RetryButton';
import { tileStyles, useTileWidth } from './tile';
import { useSteadyUrl } from './useSteadyUrl';

const SHAPE = 4 / 3;

/** A photo in a message. A press opens it over the whole screen. */
export function ChatPhoto({ file }: { file: ChatAttachment }) {
  const tr = useTr();
  const width = useTileWidth();
  const [isOpen, setOpen] = useState(false);
  const { url, broken, onError, retry } = useSteadyUrl(file.downloadUrl);
  if (!url || broken) {
    return (
      <View accessibilityRole="alert" style={[tileStyles.tile, { width, gap: 6 }]}>
        <Txt look="small" bold color={colors.danger}>{tr('The photo did not open.', 'الصورة ماظهرتش.')}</Txt>
        <RetryButton onPress={retry} />
      </View>
    );
  }
  const uri = resolveUrl(url);
  return (
    <>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={tr('Open the photo', 'افتح الصورة')} onPress={() => setOpen(true)} style={({ pressed }) => [styles.frame, { width, height: Math.round(width / SHAPE) }, pressed && tileStyles.pressed]}>
        <Image source={{ uri }} resizeMode="cover" onError={onError} style={{ width, height: Math.round(width / SHAPE) }} />
      </Pressable>
      {isOpen && <PhotoViewer uri={uri} label={tr('Photo from the chat', 'صورة من المحادثة')} onClose={() => setOpen(false)} onError={onError} />}
    </>
  );
}

const styles = StyleSheet.create({
  frame: { marginVertical: 3, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.tile },
});
