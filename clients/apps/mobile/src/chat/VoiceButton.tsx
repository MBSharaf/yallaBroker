import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import Check from 'lucide-react-native/icons/check';
import Mic from 'lucide-react-native/icons/mic';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useTr } from '../session/locale';
import { IconButton } from '../ui/Button';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import type { LocalFile } from './ChatComposer';

// A phone records AAC in an MP4 file. A browser records WebM.
const FORMAT = Platform.OS === 'web' ? { type: 'audio/webm', extension: 'webm' } : { type: 'audio/mp4', extension: 'm4a' };
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Records a voice note: one press starts it, then it is sent or thrown away. */
export function VoiceButton({ disabled, onRecorded }: { disabled: boolean; onRecorded: (file: LocalFile) => void }) {
  const tr = useTr();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const { durationMillis } = useAudioRecorderState(recorder);
  const [state, setState] = useState<'idle' | 'recording' | 'refused'>('idle');

  const start = async () => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) return setState('refused');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setState('recording');
    } catch {
      setState('refused');
    }
  };
  const finish = async (send: boolean) => {
    const seconds = Math.max(1, Math.round(durationMillis / 1000));
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    setState('idle');
    if (send && recorder.uri) onRecorded({ uri: recorder.uri, name: `voice-${Date.now()}.${FORMAT.extension}`, type: FORMAT.type, isVoice: true, seconds });
  };

  if (state !== 'recording') {
    return (
      <>
        <IconButton icon={Mic} label={tr('Record a voice note', 'سجل رسالة صوتية')} disabled={disabled} onPress={() => void start()} />
        {state === 'refused' && <Txt look="small" color={colors.danger} accessibilityRole="alert" style={{ alignSelf: 'center', maxWidth: 90 }}>{tr('No microphone access', 'المايك مقفول')}</Txt>}
      </>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <IconButton icon={Trash2} color={colors.danger} label={tr('Throw it away', 'امسح التسجيل')} onPress={() => void finish(false)} />
      <Txt look="small" bold color={colors.danger} style={{ minWidth: 34, textAlign: 'center' }}>{clock(durationMillis)}</Txt>
      <IconButton icon={Check} color={colors.green} label={tr('Send the voice note', 'ابعت التسجيل')} onPress={() => void finish(true)} />
    </View>
  );
}
