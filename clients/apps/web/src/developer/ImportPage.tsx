import { useQuery } from '@tanstack/react-query';
import { catalog, PRICE_SHEET_TYPES, toUploadFile, type PriceSheetImport } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { FileDrop, GlassButton, GlassCard, useLocale } from '@yallabroker/ui';
import { Download } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { useParams } from 'react-router';
import { useAction } from '../session/useAction';
import { ImportReviewSection } from './ImportReviewSection';
import { listingCopy } from './listingCopy';
import { ProjectDrawingsCard } from './ProjectDrawingsCard';
import { ProjectPhotosCard } from './ProjectPhotosCard';
import { projectQuery } from './queries';
import { saveTemplate } from './sheetTemplate';

export function ImportPage() {
  const { projectId = '' } = useParams();
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const project = useQuery(projectQuery(projectId)).data;
  const [preview, setPreview] = useState<PriceSheetImport>();
  const [fileName, setFileName] = useState<string>();
  const [wrongType, setWrongType] = useState(false);
  const upload = useAction((file: File) => catalog.uploadPriceSheet(projectId, toUploadFile(file)), {
    onDone: setPreview,
  });

  const handleSelectFile = (file: File) => {
    const accepted = PRICE_SHEET_TYPES.some((type) => file.name.toLowerCase().endsWith(type));
    setWrongType(!accepted);
    setPreview(undefined);
    if (!accepted) return;
    setFileName(file.name);
    upload.run(file);
  };

  return (
    <div className="flex flex-col gap-6">
      <GlassCard className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">{t.import.title}{project && `: ${project.name}`}</h2>
          <p className="mt-1 max-w-prose text-sm text-ink-soft">{t.import.intro}</p>
          <p className="mt-1 max-w-prose text-sm text-ink-soft">{listingCopy[locale].columns}</p>
        </div>
        <GlassButton type="button" variant="glass" size="sm" className="self-start" onClick={() => saveTemplate(locale)}>
          <Download aria-hidden className="size-4" />
          {listingCopy[locale].template}
        </GlassButton>
        <FileDrop
          label={t.import.file}
          hint={t.import.hint}
          accept={PRICE_SHEET_TYPES.join(',')}
          fileName={fileName}
          error={wrongType ? t.import.wrongType : upload.error}
          labels={{ prompt: t.import.prompt, replace: t.import.replace }}
          onSelect={handleSelectFile}
        />
        {upload.busy && <p role="status" className="text-sm text-ink-soft">{t.import.reading}</p>}
      </GlassCard>
      {preview && <ImportReviewSection key={preview.id} preview={preview} onChange={setPreview} />}
      <ProjectDrawingsCard projectId={projectId} />
      <ProjectPhotosCard projectId={projectId} />
    </div>
  );
}
