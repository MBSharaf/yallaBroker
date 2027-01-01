import { chatApi, resolveUrl, type ChatAttachment } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import * as DocumentPicker from 'expo-document-picker';
import Paperclip from 'lucide-react-native/icons/paperclip';
import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { useAction } from '../session/useAction';
import { IconButton } from '../ui/Button';
import { Notice } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { Composer } from './Composer';
import { RecordingLine, useVoiceRecorder, VoiceButton } from './VoiceButton';

export interface LocalFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
  isVoice: boolean;
  /** Of a voice note. */
  seconds?: number;
}

interface ChatComposerProps {
  conversationId: string;
  onSend: (text: string, files: ChatAttachment[]) => void;
}

/** The writing line of a chat, with files and voice notes. */
export function ChatComposer({ conversationId, onSend }: ChatComposerProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const tr = useTr();
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<ChatAttachment[]>([]);
  const upload = useAction((file: LocalFile) => uploadFile(conversationId, file), {
    onDone: (file) => {
      // A voice note goes at once, as in every chat app. A file waits for a text.
      if (file.isVoice) onSend('', [file.attachment]);
      else setFiles((now) => [...now, file.attachment]);
    },
  });
  const pick = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf', 'audio/*', 'video/*'], copyToCacheDirectory: true });
    const asset = picked.assets?.[0];
    if (asset) upload.run({ uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/pdf', size: asset.size, isVoice: false });
  };
  const voice = useVoiceRecorder((file) => upload.run(file));
  if (voice.state === 'recording') return <RecordingLine recorder={voice.recorder} onFinish={(isSent, durationMillis) => void voice.finish(isSent, durationMillis)} />;
  return (
    <View style={{ gap: 8 }}>
      {upload.error && <Notice tone="danger">{upload.error}</Notice>}
      {voice.state === 'refused' && <Notice tone="danger">{tr('No microphone access. Allow it in the settings of your phone.', 'المايك مقفول. اسمح بيه من إعدادات الموبايل.')}</Notice>}
      {files.length > 0 && (
        <ScrollView style={styles.files} keyboardShouldPersistTaps="handled">
          {files.map((file) => (
            <View key={file.id} style={styles.file}>
              <Paperclip size={16} color={colors.slate600} />
              <Txt look="small" numberOfLines={1} style={{ flex: 1 }}>{file.fileName}</Txt>
              <IconButton icon={X} label={`${t.actions.removeAttachment}: ${file.fileName}`} onPress={() => setFiles((now) => now.filter(({ id }) => id !== file.id))} />
            </View>
          ))}
        </ScrollView>
      )}
      <Composer
        value={draft}
        onChange={setDraft}
        placeholder={t.composerPlaceholder}
        sendLabel={t.actions.send}
        busy={upload.busy}
        hasFile={files.length > 0}
        idle={<VoiceButton disabled={upload.busy} onStart={() => void voice.start()} />}
        onSend={() => {
          onSend(draft.trim(), files);
          setDraft('');
          setFiles([]);
        }}
      >
        <IconButton icon={Paperclip} label={t.actions.attachFile} disabled={upload.busy} onPress={() => void pick()} />
      </Composer>
    </View>
  );
}

const styles = StyleSheet.create({
  // Many files scroll in their own place, so the messages keep theirs.
  files: { maxHeight: 132, flexGrow: 0 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

async function uploadFile(conversationId: string, file: LocalFile) {
  const blob = await (await fetch(file.uri)).blob();
  const prepared = await chatApi.prepareAttachment(conversationId, { fileName: file.name, contentType: file.type, sizeBytes: file.size ?? blob.size, isVoiceNote: file.isVoice, durationSeconds: file.seconds ?? null });
  const stored = await fetch(resolveUrl(prepared.uploadUrl), { method: prepared.method, headers: { 'Content-Type': file.type, ...prepared.requiredHeaders }, body: blob });
  if (!stored.ok) throw new Error(`The upload failed with ${stored.status}`);
  return { attachment: await chatApi.confirmAttachment(conversationId, prepared.attachmentId), isVoice: file.isVoice };
}
