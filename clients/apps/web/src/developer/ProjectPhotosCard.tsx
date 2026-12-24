import { ApiError } from '@yallabroker/core';
import { GlassButton, GlassCard, Notice, useLocale } from '@yallabroker/ui';
import { Image as ImageIcon } from '@yallabroker/ui/icons';
import { useRef, useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { listingCopy } from './listingCopy';
import { addProjectPhotos } from './photoFiles';
import { DEVELOPER_KEY } from './queries';

/** Photos beside the sheet: as single pictures, or as a PDF whose pages become pictures. */
export function ProjectPhotosCard({ projectId }: { projectId: string }) {
  const { locale } = useLocale();
  const t = listingCopy[locale];
  const { can } = usePermissions();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<[number, number]>();
  const [added, setAdded] = useState(0);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const add = useAction(
    async (files: File[]) => {
      try {
        return await addProjectPhotos(projectId, files, (done, total) => setProgress([done, total]));
      } catch (error) {
        setIsUnreadable(!(error instanceof ApiError));
        throw error;
      } finally {
        setProgress(undefined);
      }
    },
    { refresh: [DEVELOPER_KEY], onDone: setAdded },
  );
  if (!can('projects.edit')) return null;
  return (
    <GlassCard className="flex flex-col items-start gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t.photosTitle}</h2>
        <p className="mt-1 max-w-prose text-sm text-ink-soft">{t.photosText}</p>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        aria-label={t.photosButton}
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          setAdded(0);
          setIsUnreadable(false);
          if (files.length > 0) add.run(files);
        }}
      />
      <GlassButton type="button" variant="glass" disabled={add.busy} onClick={() => input.current?.click()}>
        <ImageIcon aria-hidden className="size-4" />
        {t.photosButton}
      </GlassButton>
      {progress && <p role="status" className="text-sm text-ink-soft">{t.photosBusy(...progress)}</p>}
      {add.error && <Notice tone="danger">{isUnreadable ? t.photosFailed : add.error}</Notice>}
      {added > 0 && <Notice tone="success">{t.photosDone(added)}</Notice>}
    </GlassCard>
  );
}
