import { resolveUrl, type ChatAttachment } from '@yallabroker/core';
import ExternalLink from 'lucide-react-native/icons/external-link';
import FileText from 'lucide-react-native/icons/file-text';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTr } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { tileStyles, useTileWidth } from './tile';

const KB = 1024;
const MB = KB * KB;
const fileSize = (bytes: number) => (bytes < KB ? `${bytes} B` : bytes < MB ? `${Math.round(bytes / KB)} KB` : `${(bytes / MB).toFixed(1)} MB`);

/** A PDF or another document: its name and size. The phone opens it in its own app. */
export function FileRow({ file }: { file: ChatAttachment }) {
  const tr = useTr();
  const width = useTileWidth();
  const [failed, setFailed] = useState(false);
  const open = () => {
    setFailed(false);
    Linking.openURL(resolveUrl(file.downloadUrl)).catch(() => setFailed(true));
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr(`Open the file ${file.fileName}, ${fileSize(file.sizeBytes)}`, `افتح الملف ${file.fileName}، ${fileSize(file.sizeBytes)}`)} onPress={open} style={({ pressed }) => [tileStyles.tile, tileStyles.row, { width }, pressed && tileStyles.pressed]}>
      <View style={styles.icon}>
        <FileText size={20} color={colors.slate900} />
      </View>
      <View style={styles.about}>
        <Txt look="small" bold numberOfLines={2}>{file.fileName}</Txt>
        <Txt code look="small" color={colors.slate600}>{fileSize(file.sizeBytes)}</Txt>
        {failed && <Txt look="small" bold color={colors.danger} accessibilityRole="alert">{tr('The file did not open.', 'الملف مافتحش.')}</Txt>}
      </View>
      <ExternalLink size={16} color={colors.slate600} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tile },
  about: { flex: 1 },
});
