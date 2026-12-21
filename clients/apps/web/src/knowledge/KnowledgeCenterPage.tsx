import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  type KnowledgeCategoryValue,
  type KnowledgeVisibilityModeValue,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import {
  cn,
  EmeraldHeroCard,
  GlassButton,
  GlassCard,
  Notice,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import { BookOpen, Bot, FileText, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { projectsQuery } from '../developer/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { CreateKnowledgeModal } from './CreateKnowledgeModal';
import { KnowledgeDetailPanel } from './KnowledgeDetailPanel';
import { VISIBILITY_TONE } from './knowledgeStyles';
import {
  developerKnowledgeQuery,
  knowledgeDetailQuery,
  libraryKnowledgeQuery,
} from './queries';

export function KnowledgeCenterPage() {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].knowledge;
  const user = useUser();
  const { can } = usePermissions();
  const [searchParams] = useSearchParams();

  const isDeveloper = user.companyType === CompanyType.Developer;
  const canCreate = isDeveloper && can('knowledge.create');
  const canEdit = isDeveloper && can('knowledge.edit');
  const canDelete = isDeveloper && can('knowledge.delete');
  const canManageAi = isDeveloper && can('knowledge.ai_sources.manage');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('');
  const [aiOnly, setAiOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('docId'));
  const [createOpen, setCreateOpen] = useState(false);

  const filter = {
    search: search.trim() || undefined,
    category: categoryFilter ? (Number(categoryFilter) as KnowledgeCategoryValue) : undefined,
    visibilityMode:
      isDeveloper && visibilityFilter
        ? (Number(visibilityFilter) as KnowledgeVisibilityModeValue)
        : undefined,
    aiSourceOnly: isDeveloper && aiOnly ? true : undefined,
  };

  const listQuery = useQuery(
    isDeveloper ? developerKnowledgeQuery(filter) : libraryKnowledgeQuery(filter),
  );
  const devProjects = useQuery({
    ...projectsQuery,
    enabled: isDeveloper && can('projects.view'),
  });

  const activeId = selectedId ?? listQuery.data?.items[0]?.id ?? null;
  const detailQuery = useQuery({
    ...knowledgeDetailQuery(activeId ?? '', isDeveloper),
    enabled: Boolean(activeId),
  });

  return (
    <div className="space-y-6">
      <EmeraldHeroCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-100/90">
            <BookOpen aria-hidden className="size-4" />
            {t.title}
          </div>
          <p className="max-w-2xl text-sm text-emerald-50/90">
            {isDeveloper ? t.subtitleDev : t.subtitleBrok}
          </p>
        </div>
        {canCreate ? (
          <GlassButton onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden className="me-1.5 size-4" />
            {t.newDoc}
          </GlassButton>
        ) : null}
      </EmeraldHeroCard>

      {isDeveloper ? (
        <Notice tone="gold">{t.aiBanner}</Notice>
      ) : null}

      <GlassCard className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full rounded-control border border-hairline bg-canvas py-2 pe-3 ps-9 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          />
        </div>

        <select
          aria-label={t.allCategories}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-control border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
        >
          <option value="">{t.allCategories}</option>
          {Object.entries(t.categories).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>

        {isDeveloper ? (
          <>
            <select
              aria-label={t.allVisibilities}
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value)}
              className="rounded-control border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            >
              <option value="">{t.allVisibilities}</option>
              {Object.entries(t.visibilities).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 rounded-control border border-hairline bg-canvas px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={aiOnly}
                onChange={(e) => setAiOnly(e.target.checked)}
                className="size-4 accent-emerald-700"
              />
              <span>{t.aiOnlyFilter}</span>
            </label>
          </>
        ) : null}
      </GlassCard>

      <QueryView query={listQuery}>
        {(page) =>
          page.items.length === 0 ? (
            <GlassCard className="py-12 text-center">
              <BookOpen aria-hidden className="mx-auto size-10 text-ink-soft/60" />
              <h2 className="mt-3 text-base font-bold text-ink">{t.emptyTitle}</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-ink-soft">
                {isDeveloper ? t.emptyDev : t.emptyBrok}
              </p>
              {canCreate ? (
                <GlassButton className="mt-4" onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden className="me-1.5 size-4" />
                  {t.newDoc}
                </GlassButton>
              ) : null}
            </GlassCard>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <ul className="space-y-2.5 lg:col-span-5">
                {page.items.map((doc) => {
                  const isActive = doc.id === activeId;
                  return (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(doc.id)}
                        className={cn(
                          'w-full rounded-panel border p-4 text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
                          isActive
                            ? 'border-emerald-600 bg-emerald-500/10 shadow-sm'
                            : 'border-hairline bg-surface hover:border-emerald-500/40',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-ink">{doc.title}</p>
                          {doc.isAiSourceEnabled ? (
                            <span
                              title={t.aiSourceOn}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                            >
                              <Bot aria-hidden className="size-3" />
                              AI
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">
                          {doc.developerName} · {doc.projectName ?? t.projectScopeAll}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <StatusPill tone="neutral">{t.categories[doc.category]}</StatusPill>
                          <StatusPill tone={VISIBILITY_TONE[doc.visibilityMode]}>
                            {t.visibilities[doc.visibilityMode]}
                          </StatusPill>
                          {doc.hasVerifiedFile ? (
                            <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                              <FileText aria-hidden className="size-3.5" />
                              {t.versionLabel(doc.currentVersionNumber)}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="lg:col-span-7">
                {activeId ? (
                  <QueryView query={detailQuery}>
                    {(detail) => (
                      <KnowledgeDetailPanel
                        detail={detail}
                        isDeveloper={isDeveloper}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        canManageAi={canManageAi}
                        onDeleted={() => setSelectedId(null)}
                      />
                    )}
                  </QueryView>
                ) : (
                  <GlassCard className="py-10 text-center text-sm text-ink-soft">
                    {t.selectPrompt}
                  </GlassCard>
                )}
              </div>
            </div>
          )
        }
      </QueryView>

      {canCreate ? (
        <CreateKnowledgeModal
          open={createOpen}
          projects={devProjects.data ?? []}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => setSelectedId(created.summary.id)}
        />
      ) : null}
    </div>
  );
}
