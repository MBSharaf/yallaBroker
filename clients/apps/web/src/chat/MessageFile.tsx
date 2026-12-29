import { ChatMessageType, type ChatAttachment as Attachment } from '@yallabroker/core';
import { FileText } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { formatFileSize } from './chatStyles';

/** One file of a chat message. */
export function MessageFile({ file }: { file: Attachment }) {
  // The server signs a new link every time the messages reload, and a new address makes a
  // player start over. So the first link stays until it stops working.
  const [src, setSrc] = useState(file.downloadUrl);
  const renew = () => setSrc(file.downloadUrl);
  const kind = file.attachmentKind;

  if (kind === ChatMessageType.Image) {
    return (
      <a href={file.downloadUrl} target="_blank" rel="noreferrer">
        <img src={src} onError={renew} alt={file.fileName} loading="lazy" className="max-h-56 rounded-xl object-cover" />
      </a>
    );
  }
  if (kind === ChatMessageType.Audio || kind === ChatMessageType.VoiceNote) {
    return (
      <div className="flex flex-col gap-1">
        <audio controls src={src} onError={renew} className="h-9 max-w-full" />
        <span className="text-xs opacity-80">
          {file.fileName} {file.durationSeconds ? `(${file.durationSeconds}s)` : ''}
        </span>
      </div>
    );
  }
  if (kind === ChatMessageType.Video) {
    return <video controls src={src} onError={renew} className="max-h-56 rounded-xl" />;
  }
  return (
    <a href={file.downloadUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-black/10 px-3 py-1.5 text-xs font-semibold underline">
      <FileText aria-hidden className="size-4" />
      {file.fileName} ({formatFileSize(file.sizeBytes)})
    </a>
  );
}
