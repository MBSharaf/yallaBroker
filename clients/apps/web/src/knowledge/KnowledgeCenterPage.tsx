import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  type KnowledgeCategoryValue,
  type KnowledgeVisibilityModeValue,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import {
  GlassButton,
  GlassCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import { BookOpen, FileText, Plus, Search } from '@yallabroker/ui/icons';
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
import { revealDetail } from '../session/revealDetail';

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
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1' && isDeveloper);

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
    <div className="s-row">
      <div className="s-hd mb-0">
        <p className="s-sub">{isDeveloper ? t.subtitleDev : t.subtitleBrok}</p>
        {canCreate && (
          <GlassButton onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden className="size-4" />
            {t.newDoc}
          </GlassButton>
        )}
      </div>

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
            className="w-full rounded-panel border border-hairline bg-canvas py-2 pe-3 ps-9 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-accent"
          />
        </div>

        <select
          aria-label={t.allCategories}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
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
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            >
              <option value="">{t.allVisibilities}</option>
              {Object.entries(t.visibilities).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={aiOnly}
                onChange={(e) => setAiOnly(e.target.checked)}
                className="size-4 accent-emerald-deep"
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
              <h2 className="mt-3 text-base font-semibold text-ink">{t.emptyTitle}</h2>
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
            <div className="s-row s-g53">
              <GlassCard className="self-start p-3!"><ul className="s-list">
                {page.items.map((doc) => {
                  const isActive = doc.id === activeId;
                  return (
                    <li key={doc.id} className="s-list">
                      <button type="button" aria-current={isActive ? 'true' : undefined} onClick={() => { setSelectedId(doc.id); revealDetail(); }}>
                        <span className="s-ico"><FileText aria-hidden className="size-4.5" /></span>
                        <span className="min-w-0 flex-1 font-medium">
                          <bdi className="block">{doc.title}</bdi>
                          <small>
                            {t.categories[doc.category]} · <bdi>{isDeveloper ? (doc.projectName ?? t.projectScopeAll) : doc.developerName}</bdi>
                          </small>
                        </span>
                        <span className="grid justify-items-end gap-1">
                          <StatusPill tone={VISIBILITY_TONE[doc.visibilityMode]}>{t.visibilities[doc.visibilityMode]}</StatusPill>
                          {isDeveloper && doc.isAiSourceEnabled && <StatusPill tone="success">{t.aiSourceOn}</StatusPill>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul></GlassCard>

              <div id="detail" className="min-w-0 scroll-mt-20">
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
      {isDeveloper && <p className="s-note">{t.aiBanner}</p>}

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
