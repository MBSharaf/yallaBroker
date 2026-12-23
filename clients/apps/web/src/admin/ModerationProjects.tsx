import { useQuery } from '@tanstack/react-query';
import { platformAdminApi, type ModeratableProject } from '@yallabroker/core';
import { Avatar, GlassButton, GlassCard, Modal, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { controlCopy } from './controlCopy';

const KEY = ['admin', 'moderation', 'projects'];

/** Takes a violating project off the market, and brings it back. */
export function ModerationProjects() {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const [hiding, setHiding] = useState<ModeratableProject>();
  const projects = useQuery({ queryKey: [...KEY, search], queryFn: () => platformAdminApi.moderationProjects(search.trim() || undefined) });
  const hide = useAction(({ id, reason }: { id: string; reason: string }) => platformAdminApi.hideProject(id, reason), { refresh: [KEY], onDone: () => setHiding(undefined) });
  const show = useAction((id: string) => platformAdminApi.showProject(id), { refresh: [KEY] });
  return (
    <GlassCard>
      <TextField label={t.projectSearch} type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="mb-3 max-w-md" />
      {show.error && <Notice tone="danger">{show.error}</Notice>}
      <QueryView query={projects}>
        {({ items }) =>
          items.length === 0 ? <p className="s-sub py-8 text-center">{t.noProjects}</p> : (
            <ul className="divide-y divide-hairline">
              {items.map((project) => (
                <li key={project.projectId} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={project.developerName} />
                  <div className="min-w-0 flex-1 basis-52">
                    <h2 className="font-medium wrap-anywhere"><bdi>{project.name}</bdi></h2>
                    <p className="s-sub"><bdi>{project.developerName}</bdi> · {project.city}</p>
                    {project.hiddenReason && <p className="mt-1 text-sm wrap-anywhere">{project.hiddenReason}</p>}
                  </div>
                  <StatusPill tone={project.hiddenReason ? 'danger' : 'success'}>{project.hiddenReason ? t.hidden : t.onMarket}</StatusPill>
                  {can('platform.projects.hide') && (project.hiddenReason
                    ? <GlassButton size="sm" variant="glass" disabled={show.busy} aria-label={`${t.show}: ${project.name}`} onClick={() => show.run(project.projectId)}>{t.show}</GlassButton>
                    : <GlassButton size="sm" variant="glass" className="text-danger" aria-label={`${t.hide}: ${project.name}`} onClick={() => setHiding(project)}>{t.hide}</GlassButton>)}
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      {hiding && (
        <Modal open onClose={() => setHiding(undefined)} closeLabel={t.close} title={t.hideTitle(hiding.name)} description={t.hideText}>
          <form className="flex flex-col gap-5" onSubmit={onFields<'reason'>(({ reason }) => hide.run({ id: hiding.projectId, reason }))}>
            {hide.error && <Notice tone="danger">{hide.error}</Notice>}
            <TextField name="reason" minLength={5} maxLength={500} required autoFocus label={t.hideReason} />
            <GlassButton type="submit" variant="danger" disabled={hide.busy}>{t.hide}</GlassButton>
          </form>
        </Modal>
      )}
    </GlassCard>
  );
}
