import { useQuery } from '@tanstack/react-query';
import { ApiError, DrawingPageStatus, drawings, isReading, MAX_DRAWING_PAGES, type DrawingJob, type ModelDrawing } from '@yallabroker/core';
import { catalogCopy, drawingsCopy } from '@yallabroker/core/copy';
import { FileDrop, GlassButton, GlassCard, Modal, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText, Trash2 } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { UnitDrawingCard } from '../floorplan/UnitDrawingCard';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { uploadDrawings, type DrawingStep } from './photoFiles';
import { DEVELOPER_KEY, drawingsQuery } from './queries';

/** The second file of a project, beside its sheet: one PDF. Nothing more is asked of the developer. */
export function ProjectDrawingsCard({ projectId }: { projectId: string }) {
  const { locale } = useLocale();
  const t = drawingsCopy[locale];
  const { can } = usePermissions();
  const mayEdit = can('projects.edit');
  const { data } = useQuery(drawingsQuery(projectId));
  const [step, setStep] = useState<DrawingStep>();
  const [problem, setProblem] = useState<string>();
  const [open, setOpen] = useState<ModelDrawing>();
  const [sent, setSent] = useState<{ isCutShort: boolean }>();
  const upload = useAction(
    async (file: File) => {
      try {
        return await uploadDrawings(projectId, file, setStep);
      } catch (error) {
        if (!(error instanceof ApiError)) setProblem(t.unreadable);
        throw error;
      } finally {
        setStep(undefined);
      }
    },
    { refresh: [DEVELOPER_KEY], onDone: setSent },
  );

  const choose = (file: File) => {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    setProblem(isPdf ? undefined : t.wrongType);
    setSent(undefined);
    if (isPdf) upload.run(file);
  };
  const jobs = data?.jobs ?? [];
  if (!mayEdit && jobs.length === 0) return null;

  return (
    <GlassCard className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold">{t.title}</h2>
        <p className="mt-1 max-w-prose text-sm text-ink-soft">{t.text}</p>
      </div>
      {mayEdit && !upload.busy && (
        <FileDrop label={t.file} hint={t.hint} accept="application/pdf,.pdf" error={problem ?? upload.error} labels={{ prompt: t.prompt, replace: t.replace }} onSelect={choose} />
      )}
      {upload.busy && <p role="status" className="text-sm text-ink-soft">{step ? t[step.step](step.done, step.total) : t.preparing(1, 1)}</p>}
      {sent && !upload.busy && <Notice tone="success">{t.done}{sent.isCutShort && ` ${t.cutShort(MAX_DRAWING_PAGES)}`}</Notice>}
      {jobs.length > 0 && data && !data.canRead && <Notice tone="gold">{t.notConnected}</Notice>}
      {jobs.length > 0 && data?.units === 0 && <Notice tone="gold">{t.needsUnits}</Notice>}
      {jobs.map((job) => <Job key={job.jobId} job={job} mayEdit={mayEdit} canRead={data?.canRead ?? false} />)}
      {data && jobs.length > 0 && data.units > 0 && (data.unitsWithPlan > 0 || isReading(data) || data.canRead) && (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">{t.coverage(data.unitsWithPlan, data.units)}</p>
          <ul className="s-row s-g3">
            {data.models.map((model) => <Model key={`${model.code}-${model.bedrooms}-${model.areaSqm}`} model={model} onOpen={() => setOpen(model)} />)}
          </ul>
        </div>
      )}
      {open?.drawing && (
        <Modal open onClose={() => setOpen(undefined)} closeLabel={catalogCopy[locale].close} title={open.code ?? t.noCode} description={t.units(open.units)}>
          <UnitDrawingCard drawing={open.drawing} />
        </Modal>
      )}
    </GlassCard>
  );
}

function Job({ job: { jobId, fileName, pages }, mayEdit, canRead }: { job: DrawingJob; mayEdit: boolean; canRead: boolean }) {
  const { locale } = useLocale();
  const t = drawingsCopy[locale];
  const [asking, setAsking] = useState(false);
  const retry = useAction(() => drawings.retry(jobId), { refresh: [DEVELOPER_KEY] });
  const remove = useAction(() => drawings.remove(jobId), { refresh: [DEVELOPER_KEY], onDone: () => setAsking(false) });
  const read = pages.filter(({ status }) => status === DrawingPageStatus.Read).length;
  const failed = pages.filter(({ status }) => status === DrawingPageStatus.Failed).length;
  const error = retry.error ?? remove.error;
  return (
    <div className="flex flex-col gap-3 rounded-panel border border-hairline bg-surface/90 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <FileText aria-hidden className="size-4 shrink-0 text-ink-soft" />
        <bdi className="min-w-0 truncate text-sm font-semibold">{fileName}</bdi>
        {canRead && <span role="status" className="text-sm text-ink-soft">{t.progress(read, pages.length)}</span>}
        {mayEdit && (
          <GlassButton size="icon" variant="ghost" className="ms-auto" aria-label={`${t.remove}: ${fileName}`} onClick={() => setAsking(true)}>
            <Trash2 aria-hidden className="size-4 text-danger" />
          </GlassButton>
        )}
      </div>
      {canRead && <progress value={read + failed} max={pages.length} aria-label={fileName} className="h-1.5 w-full accent-emerald-deep" />}
      {error && <Notice tone="danger">{error}</Notice>}
      {failed > 0 && (
        <Notice tone="gold" action={mayEdit && canRead ? <GlassButton size="sm" variant="glass" disabled={retry.busy} onClick={() => retry.run()}>{t.retry}</GlassButton> : undefined}>{t.failed(failed)}</Notice>
      )}
      {asking && (
        <Modal open onClose={() => setAsking(false)} closeLabel={catalogCopy[locale].close} title={`${t.remove}: ${fileName}`} description={t.removeText}>
          <GlassButton variant="danger" disabled={remove.busy} onClick={() => remove.run()}>{t.remove}</GlassButton>
        </Modal>
      )}
    </div>
  );
}

function Model({ model: { code, bedrooms, areaSqm, units, drawing }, onOpen }: { model: ModelDrawing; onOpen: () => void }) {
  const { locale } = useLocale();
  const t = drawingsCopy[locale];
  const state = drawing?.plan ? 'drawn' : drawing?.url ? 'original' : 'none';
  const name = code ?? t.noCode;
  const facts = [t.units(units), bedrooms === null ? '' : t.rooms(bedrooms), `${areaSqm} ${catalogCopy[locale].sqm}`].filter(Boolean).join(' · ');
  return (
    <li className="flex min-w-0 flex-col items-start gap-2 rounded-panel border border-hairline bg-surface/90 p-3">
      <div className="flex w-full items-center justify-between gap-2">
        <bdi className="truncate font-semibold">{name}</bdi>
        <StatusPill tone={state === 'drawn' ? 'success' : state === 'original' ? 'gold' : 'neutral'}>{t.states[state]}</StatusPill>
      </div>
      <p className="text-xs text-ink-soft">{facts}</p>
      {state !== 'none' && <GlassButton size="sm" variant="glass" aria-label={t.open(name)} onClick={onOpen}>{t.show}</GlassButton>}
    </li>
  );
}
