import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  errorMessage,
  knowledgeApi,
  KnowledgeCategory,
  KnowledgeDocumentStatus,
  KnowledgeVisibilityMode,
  type KnowledgeCategoryValue,
  type KnowledgeDocumentDetail,
  type KnowledgeDocumentStatusValue,
  type KnowledgeVisibilityModeValue,
  type Project,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, useLocale, useToast } from '@yallabroker/ui';
import { useState, type FormEvent } from 'react';
import { KNOWLEDGE_KEY } from './queries';

interface CreateKnowledgeModalProps {
  open: boolean;
  projects: readonly Project[];
  onClose: () => void;
  onCreated: (doc: KnowledgeDocumentDetail) => void;
}

const INPUT_CLASS =
  'mt-1 w-full rounded-input border border-hairline bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-accent';

export function CreateKnowledgeModal({
  open,
  projects,
  onClose,
  onCreated,
}: CreateKnowledgeModalProps) {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].knowledge;
  const toast = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<KnowledgeCategoryValue>(KnowledgeCategory.ProjectBrochure);
  const [projectId, setProjectId] = useState('');
  const [visibilityMode, setVisibilityMode] = useState<KnowledgeVisibilityModeValue>(
    KnowledgeVisibilityMode.PublicApprovedBrokerages,
  );
  const [initialStatus, setInitialStatus] = useState<KnowledgeDocumentStatusValue>(
    KnowledgeDocumentStatus.Active,
  );
  const [tagsCsv, setTagsCsv] = useState('');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [isAiSourceEnabled, setIsAiSourceEnabled] = useState(true);

  const createMutation = useMutation({
    mutationFn: () =>
      knowledgeApi.createDocument({
        title: title.trim(),
        description: description.trim() || null,
        category,
        projectId: projectId || null,
        visibilityMode,
        initialStatus,
        isAiSourceEnabled,
        languageCode: 'both',
        tagsCsv: tagsCsv.trim() || null,
        faqQuestion: faqQuestion.trim() || null,
        faqAnswer: faqAnswer.trim() || null,
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      toast(t.toasts.created, 'success');
      setTitle('');
      setDescription('');
      setTagsCsv('');
      setFaqQuestion('');
      setFaqAnswer('');
      onCreated(created);
      onClose();
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    createMutation.mutate();
  }

  return (
    <Modal open={open} onClose={onClose} title={t.newDoc} closeLabel={t.form.cancel}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="knw-title" className="block text-xs font-semibold text-ink-soft">
            {t.form.titleLabel}
          </label>
          <input
            id="knw-title"
            required
            maxLength={220}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.form.titlePlaceholder}
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="knw-cat" className="block text-xs font-semibold text-ink-soft">
              {t.form.categoryLabel}
            </label>
            <select
              id="knw-cat"
              value={category}
              onChange={(e) => setCategory(Number(e.target.value) as KnowledgeCategoryValue)}
              className={INPUT_CLASS}
            >
              {Object.entries(t.categories).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="knw-proj" className="block text-xs font-semibold text-ink-soft">
              {t.form.projectLabel}
            </label>
            <select
              id="knw-proj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">{t.projectScopeAll}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="knw-vis" className="block text-xs font-semibold text-ink-soft">
              {t.form.visibilityLabel}
            </label>
            <select
              id="knw-vis"
              value={visibilityMode}
              onChange={(e) =>
                setVisibilityMode(Number(e.target.value) as KnowledgeVisibilityModeValue)
              }
              className={INPUT_CLASS}
            >
              {Object.entries(t.visibilities).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="knw-status" className="block text-xs font-semibold text-ink-soft">
              {t.form.statusLabel}
            </label>
            <select
              id="knw-status"
              value={initialStatus}
              onChange={(e) =>
                setInitialStatus(Number(e.target.value) as KnowledgeDocumentStatusValue)
              }
              className={INPUT_CLASS}
            >
              {Object.entries(t.statuses).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="knw-desc" className="block text-xs font-semibold text-ink-soft">
            {t.form.descriptionLabel}
          </label>
          <textarea
            id="knw-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="knw-faq-q" className="block text-xs font-semibold text-ink-soft">
            {t.form.faqQuestionLabel}
          </label>
          <input
            id="knw-faq-q"
            value={faqQuestion}
            onChange={(e) => setFaqQuestion(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="knw-faq-a" className="block text-xs font-semibold text-ink-soft">
            {t.form.faqAnswerLabel}
          </label>
          <textarea
            id="knw-faq-a"
            rows={3}
            value={faqAnswer}
            onChange={(e) => setFaqAnswer(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="knw-tags" className="block text-xs font-semibold text-ink-soft">
            {t.form.tagsLabel}
          </label>
          <input
            id="knw-tags"
            value={tagsCsv}
            onChange={(e) => setTagsCsv(e.target.value)}
            placeholder="brochure, payment-plan, 2026"
            className={INPUT_CLASS}
          />
        </div>

        <label className="flex items-center gap-2 rounded-control border border-hairline bg-canvas/70 px-3 py-2.5 text-sm">
          <input
            type="checkbox"
            checked={isAiSourceEnabled}
            onChange={(e) => setIsAiSourceEnabled(e.target.checked)}
            className="size-4 accent-emerald-deep"
          />
          <span className="font-medium text-ink">{t.form.aiToggleLabel}</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <GlassButton type="button" variant="ghost" onClick={onClose}>
            {t.form.cancel}
          </GlassButton>
          <GlassButton type="submit" disabled={createMutation.isPending || !title.trim()}>
            {createMutation.isPending ? t.form.saving : t.form.save}
          </GlassButton>
        </div>
      </form>
    </Modal>
  );
}
