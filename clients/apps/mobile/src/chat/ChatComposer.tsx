import { chatApi, type ChatAttachment } from '@yallabroker/core';
import { chatCopy } from '@yallabroker/core/copy';
import * as DocumentPicker from 'expo-document-picker';
import Paperclip from 'lucide-react-native/icons/paperclip';
import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { IconButton } from '../ui/Button';
import { Notice } from '../ui/Pill';
import { Txt } from '../ui/Txt';
import { Composer } from './Composer';
import { VoiceButton } from './VoiceButton';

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
  busy: boolean;
  onSend: (text: string, files: ChatAttachment[], clear: () => void) => void;
}

/** The writing line of a chat, with files and voice notes. */
export function ChatComposer({ conversationId, busy, onSend }: ChatComposerProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<ChatAttachment[]>([]);
  const clear = () => {
    setDraft('');
    setFiles([]);
  };
  const upload = useAction((file: LocalFile) => uploadFile(conversationId, file), {
    onDone: (file) => {
      // A voice note goes at once, as in every chat app. A file waits for a text.
      if (file.isVoice) onSend('', [file.attachment], clear);
      else setFiles((now) => [...now, file.attachment]);
    },
  });
  const pick = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf', 'audio/*', 'video/*'], copyToCacheDirectory: true });
    const asset = picked.assets?.[0];
    if (asset) upload.run({ uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/pdf', size: asset.size, isVoice: false });
  };
  return (
    <View style={{ gap: 8 }}>
      {upload.error && <Notice tone="danger">{upload.error}</Notice>}
      {files.map((file) => (
        <View key={file.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Paperclip size={16} />
          <Txt look="small" numberOfLines={1} style={{ flex: 1 }}>{file.fileName}</Txt>
          <IconButton icon={X} label={`${t.actions.removeAttachment}: ${file.fileName}`} onPress={() => setFiles((now) => now.filter(({ id }) => id !== file.id))} />
        </View>
      ))}
      <Composer value={draft} onChange={setDraft} placeholder={t.composerPlaceholder} sendLabel={t.actions.send} busy={busy || upload.busy} hasFile={files.length > 0} onSend={() => onSend(draft.trim(), files, clear)}>
        <IconButton icon={Paperclip} label={t.actions.attachFile} disabled={upload.busy} onPress={() => void pick()} />
        <VoiceButton disabled={busy || upload.busy} onRecorded={(file) => upload.run(file)} />
      </Composer>
    </View>
  );
}

async function uploadFile(conversationId: string, file: LocalFile) {
  const blob = await (await fetch(file.uri)).blob();
  const prepared = await chatApi.prepareAttachment(conversationId, { fileName: file.name, contentType: file.type, sizeBytes: file.size ?? blob.size, isVoiceNote: file.isVoice, durationSeconds: file.seconds ?? null });
  const stored = await fetch(prepared.uploadUrl, { method: prepared.method, headers: { 'Content-Type': file.type, ...prepared.requiredHeaders }, body: blob });
  if (!stored.ok) throw new Error(`The upload failed with ${stored.status}`);
  return { attachment: await chatApi.confirmAttachment(conversationId, prepared.attachmentId), isVoice: file.isVoice };
}
