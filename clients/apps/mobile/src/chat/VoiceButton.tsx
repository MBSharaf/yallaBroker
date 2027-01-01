import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState, type AudioRecorder } from 'expo-audio';
import Mic from 'lucide-react-native/icons/mic';
import SendHorizontal from 'lucide-react-native/icons/send-horizontal';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { IconButton } from '../ui/Button';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import type { LocalFile } from './ChatComposer';
import { stopVoiceNotes } from './useVoiceNote';

// A phone records AAC in an MP4 file. A browser records WebM.
const FORMAT = Platform.OS === 'web' ? { type: 'audio/webm', extension: 'webm' } : { type: 'audio/mp4', extension: 'm4a' };
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Records a voice note: one press starts it, then it is sent or thrown away. */
export function useVoiceRecorder(onRecorded: (file: LocalFile) => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, setState] = useState<'idle' | 'recording' | 'refused'>('idle');
  const start = async () => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) return setState('refused');
      stopVoiceNotes();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setState('recording');
    } catch {
      setState('refused');
    }
  };
  const finish = async (send: boolean, durationMillis: number) => {
    setState('idle');
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    if (send && recorder.uri) onRecorded({ uri: recorder.uri, name: `voice-${Date.now()}.${FORMAT.extension}`, type: FORMAT.type, isVoice: true, seconds: Math.max(1, Math.round(durationMillis / 1000)) });
  };
  return { recorder, state, start, finish };
}

export function VoiceButton({ disabled, onStart }: { disabled: boolean; onStart: () => void }) {
  const tr = useTr();
  return <IconButton icon={Mic} label={tr('Record a voice note', 'سجل رسالة صوتية')} disabled={disabled} onPress={onStart} />;
}

/** Takes the whole writing line while a voice note is recorded. */
export function RecordingLine({ recorder, onFinish }: { recorder: AudioRecorder; onFinish: (send: boolean, durationMillis: number) => void }) {
  const tr = useTr();
  const { rtl } = useLocale();
  const { durationMillis } = useAudioRecorderState(recorder);
  return (
    <View style={styles.line}>
      <IconButton icon={Trash2} color={colors.danger} label={tr('Throw it away', 'امسح التسجيل')} onPress={() => onFinish(false, durationMillis)} />
      <View style={styles.time}>
        <View style={styles.dot} />
        <Txt bold color={colors.danger}>{clock(durationMillis)}</Txt>
      </View>
      <IconButton icon={SendHorizontal} flip={rtl} color={colors.green} label={tr('Send the voice note', 'ابعت التسجيل')} onPress={() => onFinish(true, durationMillis)} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46 },
  time: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
});
