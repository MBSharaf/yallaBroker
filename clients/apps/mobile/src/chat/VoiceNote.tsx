import type { ChatAttachment } from '@yallabroker/core';
import Pause from 'lucide-react-native/icons/pause';
import Play from 'lucide-react-native/icons/play';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTr } from '../session/locale';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { RetryButton } from './RetryButton';
import { SeekBar } from './SeekBar';
import { tileStyles, useTileWidth } from './tile';
import { useVoiceNote } from './useVoiceNote';

const MINUTE = 60;
const clock = (seconds: number) => `${Math.floor(seconds / MINUTE)}:${String(Math.floor(seconds) % MINUTE).padStart(2, '0')}`;

/** A voice message that plays inside the chat. */
export function VoiceNote({ file }: { file: ChatAttachment }) {
  const tr = useTr();
  const width = useTileWidth();
  const { state, position, total, canSeek, toggle, seek } = useVoiceNote(file.downloadUrl, file.durationSeconds);
  const passed = clock(position);
  const length = clock(total);
  const Icon = state === 'playing' ? Pause : Play;
  return (
    <View style={[tileStyles.tile, { width }]}>
      <View style={tileStyles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={state === 'playing' || state === 'loading' ? tr('Pause the voice message', 'وقّف الرسالة الصوتية') : tr('Play the voice message', 'شغّل الرسالة الصوتية')}
          accessibilityState={{ busy: state === 'loading' }}
          onPress={toggle}
          style={({ pressed }) => [styles.play, pressed && tileStyles.pressed]}
        >
          {state === 'loading' ? <ActivityIndicator color={colors.white} /> : <Icon size={20} color={colors.white} fill={colors.white} />}
        </Pressable>
        <View style={styles.about}>
          <Txt look="small" bold>{tr('Voice message', 'رسالة صوتية')}</Txt>
          <SeekBar position={position} total={total} text={tr(`${passed} of ${length}`, `${passed} من ${length}`)} onSeek={canSeek ? seek : undefined} />
          <Txt code look="small" color={colors.slate600}>{`${passed} / ${length}`}</Txt>
        </View>
      </View>
      {state === 'failed' && (
        <View accessibilityRole="alert" style={styles.failed}>
          <Txt look="small" bold color={colors.danger}>{tr('The voice message did not play.', 'الرسالة الصوتية ماشتغلتش.')}</Txt>
          <RetryButton onPress={toggle} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.slate900 },
  about: { flex: 1 },
  failed: { gap: 6, paddingTop: 6 },
});
