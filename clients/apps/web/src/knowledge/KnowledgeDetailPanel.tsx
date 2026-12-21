import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  errorMessage,
  formatDate,
  knowledgeApi,
  KnowledgeDocumentStatus,
  type KnowledgeDocumentDetail,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Modal, StatusPill, useLocale, useToast } from '@yallabroker/ui';
import {
  Bot,
  CheckCircle2,
  Download,
  FilePlus2,
  FileText,
  History,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { DOC_STATUS_TONE, formatFileSize, VISIBILITY_TONE } from './knowledgeStyles';
import { KNOWLEDGE_KEY } from './queries';

interface KnowledgeDetailPanelProps {
  detail: KnowledgeDocumentDetail;
  isDeveloper: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canManageAi: boolean;
  onDeleted: () => void;
}

export function KnowledgeDetailPanel({
  detail,
  isDeveloper,
  canEdit,
  canDelete,
  canManageAi,
  onDeleted,
}: KnowledgeDetailPanelProps) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].knowledge;
  const toast = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [revModalOpen, setRevModalOpen] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [revQuestion, setRevQuestion] = useState('');
  const [revAnswer, setRevAnswer] = useState('');

  const { summary } = detail;

  const toggleAiMutation = useMutation({
    mutationFn: () => knowledgeApi.toggleAiSource(summary.id, !summary.isAiSourceEnabled),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      toast(t.toasts.aiUpdated, 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: (typeof KnowledgeDocumentStatus)[keyof typeof KnowledgeDocumentStatus]) =>
      knowledgeApi.setStatus(summary.id, nextStatus),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      toast(t.toasts.statusUpdated, 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => knowledgeApi.deleteDocument(summary.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      toast(t.toasts.deleted, 'success');
      onDeleted();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const revisionMutation = useMutation({
    mutationFn: () =>
      knowledgeApi.createTextRevision(summary.id, {
        changeNote: changeNote.trim(),
        faqQuestion: revQuestion.trim() || null,
        faqAnswer: revAnswer.trim(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      toast(t.toasts.revisionAdded, 'success');
      setChangeNote('');
      setRevAnswer('');
      setRevModalOpen(false);
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const uploadFileMutation = useMutation({
    mutationFn: async (file: File) => {
      const contentType = file.type || 'application/pdf';
      const prep = await knowledgeApi.prepareVersionUpload(summary.id, {
        fileName: file.name,
        contentType,
        sizeBytes: file.size,
        changeNote: `Uploaded ${file.name}`,
      });
      const uploadRes = await fetch(prep.uploadUrl, {
        method: prep.method,
        headers: { 'Content-Type': contentType, ...prep.requiredHeaders },
        body: file,
      });
      if (!uploadRes.ok) {
        throw new Error('Upload failed');
      }
      return knowledgeApi.confirmVersionUpload(summary.id, prep.versionId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      toast(t.toasts.fileUploaded, 'success');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const downloadMutation = useMutation({
    mutationFn: (versionNumber?: number) => knowledgeApi.getDownloadUrl(summary.id, versionNumber),
    onSuccess: (res) => {
      toast(t.toasts.downloadReady, 'success');
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  function handleFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    uploadFileMutation.mutate(file);
  }

  function handleShareBrochure() {
    const text = `${summary.title} — ${summary.developerName}${
      summary.projectName ? ` (${summary.projectName})` : ''
    }${detail.faqAnswer ? `\n\n${detail.faqAnswer}` : ''}`;
    if (navigator.share) {
      void navigator.share({ title: summary.title, text });
    } else if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      toast(t.shareFile, 'success');
    }
  }

  function handleRevisionSubmit(e: FormEvent) {
    e.preventDefault();
    if (!changeNote.trim() || !revAnswer.trim()) return;
    revisionMutation.mutate();
  }

  return (
    <GlassCard className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="neutral">{t.categories[summary.category]}</StatusPill>
            <StatusPill tone={VISIBILITY_TONE[summary.visibilityMode]}>
              {t.visibilities[summary.visibilityMode]}
            </StatusPill>
            {isDeveloper ? (
              <StatusPill tone={DOC_STATUS_TONE[summary.status]}>
                {t.statuses[summary.status]}
              </StatusPill>
            ) : null}
            <StatusPill tone={summary.isAiSourceEnabled ? 'success' : 'neutral'}>
              <Bot aria-hidden className="me-1 inline size-3.5" />
              {summary.isAiSourceEnabled ? t.aiSourceOn : t.aiSourceOff}
            </StatusPill>
          </div>
          <h2 className="text-xl font-bold text-ink">{summary.title}</h2>
          <p className="text-xs text-ink-soft">
            {summary.developerName} · {summary.projectName ?? t.projectScopeAll}
            {summary.unitCode ? ` · ${summary.unitCode}` : ''} ·{' '}
            {summary.currentVersionNumber > 0 ? t.versionLabel(summary.currentVersionNumber) : 'v0'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary.hasVerifiedFile ? (
            <GlassButton
              size="sm"
              onClick={() => downloadMutation.mutate(undefined)}
              disabled={downloadMutation.isPending}
            >
              <Download aria-hidden className="me-1.5 size-4" />
              {t.downloadFile}
            </GlassButton>
          ) : null}
          <GlassButton size="sm" variant="ghost" onClick={handleShareBrochure}>
            <Share2 aria-hidden className="me-1.5 size-4" />
            {t.shareFile}
          </GlassButton>
        </div>
      </div>

      {summary.description ? (
        <p className="rounded-panel border border-hairline bg-canvas/60 p-3.5 text-sm leading-relaxed text-ink">
          {summary.description}
        </p>
      ) : null}

      {summary.faqQuestion || detail.faqAnswer ? (
        <div className="space-y-2 rounded-panel border border-emerald-500/25 bg-emerald-500/5 p-4">
          {summary.faqQuestion ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                {t.faqQuestionLabel}
              </p>
              <p className="mt-0.5 text-sm font-bold text-ink">{summary.faqQuestion}</p>
            </div>
          ) : null}
          {detail.faqAnswer ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                {t.faqAnswerLabel}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">
                {detail.faqAnswer}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {isDeveloper ? (
        <div className="flex flex-wrap items-center gap-2 border-y border-hairline py-3">
          {canManageAi ? (
            <GlassButton
              size="sm"
              variant={summary.isAiSourceEnabled ? 'ghost' : 'primary'}
              onClick={() => toggleAiMutation.mutate()}
              disabled={toggleAiMutation.isPending}
            >
              <Bot aria-hidden className="me-1.5 size-4" />
              {summary.isAiSourceEnabled ? t.toggleAiOff : t.toggleAiOn}
            </GlassButton>
          ) : null}

          {canEdit ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp"
                onChange={handleFilePicked}
                className="hidden"
              />
              <GlassButton
                size="sm"
                variant="ghost"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadFileMutation.isPending}
              >
                <Upload aria-hidden className="me-1.5 size-4" />
                {t.uploadFile}
              </GlassButton>
              <GlassButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRevQuestion(summary.faqQuestion ?? '');
                  setRevAnswer(detail.faqAnswer ?? '');
                  setRevModalOpen(true);
                }}
              >
                <FilePlus2 aria-hidden className="me-1.5 size-4" />
                {t.addRevision}
              </GlassButton>
              {summary.status !== KnowledgeDocumentStatus.Active ? (
                <GlassButton
                  size="sm"
                  variant="ghost"
                  onClick={() => statusMutation.mutate(KnowledgeDocumentStatus.Active)}
                  disabled={statusMutation.isPending}
                >
                  <CheckCircle2 aria-hidden className="me-1.5 size-4" />
                  {t.statuses[KnowledgeDocumentStatus.Active]}
                </GlassButton>
              ) : null}
            </>
          ) : null}

          {canDelete ? (
            <GlassButton
              size="sm"
              variant="danger"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
              className="ms-auto"
            >
              <Trash2 aria-hidden className="me-1.5 size-4" />
              {t.deleteDoc}
            </GlassButton>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2.5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <History aria-hidden className="size-4 text-emerald-600" />
          {t.versionsTitle} ({detail.versions.length})
        </h3>
        {detail.versions.length === 0 ? (
          <p className="text-sm text-ink-soft">{t.noVersions}</p>
        ) : (
          <ul className="space-y-2">
            {detail.versions.map((ver) => (
              <li
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-hairline bg-canvas/60 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {t.versionLabel(ver.versionNumber)}
                    </span>
                    <span className="truncate font-semibold text-ink">{ver.changeNote}</span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {ver.uploadedByDisplayName} · {formatDate(ver.publishedAtUtc, locale)}
                    {ver.fileName
                      ? ` · ${ver.fileName} (${formatFileSize(ver.fileSizeBytes)})`
                      : ''}
                  </p>
                </div>
                {ver.fileName ? (
                  <GlassButton
                    size="sm"
                    variant="ghost"
                    onClick={() => downloadMutation.mutate(ver.versionNumber)}
                    disabled={downloadMutation.isPending}
                  >
                    <FileText aria-hidden className="me-1 size-3.5" />
                    {t.downloadFile}
                  </GlassButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={revModalOpen}
        onClose={() => setRevModalOpen(false)}
        title={t.addRevision}
        closeLabel={t.form.cancel}
      >
        <form onSubmit={handleRevisionSubmit} className="space-y-3">
          <div>
            <label htmlFor="rev-note" className="block text-xs font-semibold text-ink-soft">
              {t.form.revisionNoteLabel}
            </label>
            <input
              id="rev-note"
              required
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder={t.form.revisionNotePlaceholder}
              className="mt-1 w-full rounded-control border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="rev-q" className="block text-xs font-semibold text-ink-soft">
              {t.form.faqQuestionLabel}
            </label>
            <input
              id="rev-q"
              value={revQuestion}
              onChange={(e) => setRevQuestion(e.target.value)}
              className="mt-1 w-full rounded-control border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="rev-a" className="block text-xs font-semibold text-ink-soft">
              {t.form.revisionContentLabel}
            </label>
            <textarea
              id="rev-a"
              required
              rows={4}
              value={revAnswer}
              onChange={(e) => setRevAnswer(e.target.value)}
              className="mt-1 w-full rounded-control border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <GlassButton type="button" variant="ghost" onClick={() => setRevModalOpen(false)}>
              {t.form.cancel}
            </GlassButton>
            <GlassButton
              type="submit"
              disabled={revisionMutation.isPending || !changeNote.trim() || !revAnswer.trim()}
            >
              {revisionMutation.isPending ? t.form.saving : t.form.saveRevision}
            </GlassButton>
          </div>
        </form>
      </Modal>
    </GlassCard>
  );
}
