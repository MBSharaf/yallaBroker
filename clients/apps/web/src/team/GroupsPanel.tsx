import { useQuery } from '@tanstack/react-query';
import { MembershipStatus, team, type TeamGroup, type TeamGroupInput } from '@yallabroker/core';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { Plus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { ConfirmDialog } from './ConfirmDialog';
import { teamCopy } from '@yallabroker/core/copy';
import { groupsQuery, membersQuery, TEAM_KEY } from './queries';

export function GroupsPanel() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const canEdit = usePermissions().can('team.edit');
  const groups = useQuery(groupsQuery);
  const members = useQuery(membersQuery('')).data ?? [];
  const [editing, setEditing] = useState<TeamGroup | 'new'>();
  const [deleting, setDeleting] = useState<TeamGroup>();
  const remove = useAction(team.deleteGroup, {
    done: t.groupDeleted,
    refresh: [TEAM_KEY],
    onDone: () => setDeleting(undefined),
  });

  return (
    <div className="flex flex-col gap-5">
      {canEdit && (
        <GlassButton variant="glass" className="self-start" onClick={() => setEditing('new')}>
          <Plus aria-hidden className="size-4" />
          {t.newGroup}
        </GlassButton>
      )}
      <QueryView query={groups}>
        {(items) =>
          items.length === 0 ? (
            <p className="py-10 text-center text-ink-soft">{t.noGroups}</p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((group) => (
                <li key={group.id} className="flex flex-col gap-3 rounded-panel border border-hairline bg-surface p-5">
                  <div>
                    <h3 className="font-semibold">{group.name}</h3>
                    {group.description && <p className="mt-1 text-sm text-ink-soft">{group.description}</p>}
                  </div>
                  <p className="text-sm text-ink-soft">
                    {t.people(group.membersCount)} ·{' '}
                    {members.find((member) => member.membershipId === group.leaderMembershipId)?.fullName ?? t.noLeader}
                  </p>
                  {canEdit && (
                    <div className="mt-auto flex gap-2">
                      <GlassButton variant="glass" size="sm" onClick={() => setEditing(group)}>
                        {t.edit}
                      </GlassButton>
                      <GlassButton variant="ghost" size="sm" className="text-danger" onClick={() => setDeleting(group)}>
                        {t.delete}
                      </GlassButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      {editing && (
        <GroupDialog
          group={editing === 'new' ? undefined : editing}
          leaders={members
            .filter((member) => member.status === MembershipStatus.Active)
            .map((member) => ({ value: member.membershipId, label: member.fullName }))}
          onClose={() => setEditing(undefined)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`${t.delete}: ${deleting.name}`}
          text={t.deleteGroupText}
          confirmLabel={t.delete}
          busy={remove.busy}
          error={remove.error}
          onClose={() => setDeleting(undefined)}
          onConfirm={() => remove.run(deleting.id)}
        />
      )}
    </div>
  );
}

interface GroupDialogProps {
  group?: TeamGroup;
  leaders: { value: string; label: string }[];
  onClose: () => void;
}

function GroupDialog({ group, leaders, onClose }: GroupDialogProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const save = useAction(
    (input: TeamGroupInput) => (group ? team.updateGroup(group.id, input) : team.createGroup(input)),
    { done: t.saved, refresh: [TEAM_KEY], onDone: onClose },
  );
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={group ? t.editGroup : t.newGroup}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'name' | 'description' | 'leader'>(({ name, description, leader }) =>
          save.run({ name, description: description || null, leaderMembershipId: leader || null }),
        )}
      >
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        <TextField name="name" label={t.name} defaultValue={group?.name} maxLength={120} required />
        <TextField name="description" label={t.description} defaultValue={group?.description ?? ''} maxLength={400} />
        <SelectField
          name="leader"
          label={t.leader}
          defaultValue={group?.leaderMembershipId ?? ''}
          options={[{ value: '', label: t.noLeader }, ...leaders]}
        />
        <GlassButton type="submit" disabled={save.busy}>
          {t.save}
        </GlassButton>
      </form>
    </Modal>
  );
}
