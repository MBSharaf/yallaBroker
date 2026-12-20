import { Tabs } from '@base-ui/react/tabs';
import { useQuery } from '@tanstack/react-query';
import { formatDate, MembershipStatus, team, type MemberDetail, type MemberUpdate } from '@yallabroker/core';
import { CheckboxField, GlassButton, Modal, Notice, SegmentedTabs, TextField, useLocale } from '@yallabroker/ui';
import { useState, type SubmitEvent } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { AccessFields } from './AccessFields';
import { ConfirmDialog } from './ConfirmDialog';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { OverridesForm } from './OverridesForm';
import { activityQuery, memberQuery, rolesQuery, TEAM_KEY } from './queries';

interface MemberDialogProps {
  membershipId: string;
  onClose: () => void;
}

export function MemberDialog({ membershipId, onClose }: MemberDialogProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can } = usePermissions();
  const member = useQuery(memberQuery(membershipId));
  const tabs = [
    { value: 'profile', label: t.member.profile },
    ...(can('roles.assign_permissions')
      ? [{ value: 'permissions', label: t.member.permissions }]
      : []),
    ...(can('team.activity.view') ? [{ value: 'activity', label: t.member.activity }] : []),
  ];

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      closeLabel={t.close}
      title={member.data?.fullName ?? ''}
      description={member.data?.email}
    >
      <QueryView query={member}>
        {(data) => (
          <Tabs.Root defaultValue="profile">
            <SegmentedTabs label={t.member.sections} options={tabs} />
            <Tabs.Panel value="profile" className="mt-6">
              <ProfileForm member={data} onClose={onClose} />
            </Tabs.Panel>
            <Tabs.Panel value="permissions" className="mt-6">
              <OverridesForm member={data} />
            </Tabs.Panel>
            <Tabs.Panel value="activity" className="mt-6">
              <Activity membershipId={membershipId} />
            </Tabs.Panel>
          </Tabs.Root>
        )}
      </QueryView>
    </Modal>
  );
}

function ProfileForm({ member, onClose }: { member: MemberDetail; onClose: () => void }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner } = usePermissions();
  const roles = useQuery({ ...rolesQuery, enabled: can('roles.view') }).data;
  const [roleMissing, setRoleMissing] = useState(false);
  const [confirming, setConfirming] = useState<'deactivate' | 'remove'>();

  const id = member.membershipId;
  const save = useAction((update: MemberUpdate) => team.updateMember(id, update), {
    done: t.saved,
    refresh: [TEAM_KEY, ['my-permissions']],
  });
  const act = useAction((action: () => Promise<void>) => action(), {
    done: t.member.done,
    refresh: [TEAM_KEY],
    onDone: onClose,
  });

  const mayTouch = !member.isCompanyOwner || isOwner;
  const editable = can('team.edit') && mayTouch;
  const assigned = new Set(member.roles.map((role) => role.id));
  const active = member.status === MembershipStatus.Active;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    // Without the role list the current roles are sent back unchanged.
    const roleIds = roles ? data.getAll('roles').map(String) : [...assigned];
    setRoleMissing(roleIds.length === 0);
    if (roleIds.length === 0) return;
    save.run({
      fullName: text('fullName'),
      phoneNumber: text('phoneNumber') || null,
      jobTitle: text('jobTitle'),
      teamId: text('teamId') || null,
      dataScope: Number(text('dataScope')),
      roleIds,
    });
  };

  return (
    <form className="flex flex-col gap-6" onSubmit={submit}>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      {act.error && !confirming && <Notice tone="danger">{act.error}</Notice>}
      <fieldset disabled={!editable} className="grid gap-5 sm:grid-cols-2">
        <TextField name="fullName" label={t.name} defaultValue={member.fullName} maxLength={200} required />
        <TextField name="jobTitle" label={t.jobTitle} defaultValue={member.jobTitle} maxLength={150} required />
        <TextField name="phoneNumber" type="tel" dir="ltr" label={t.phone} defaultValue={member.phoneNumber ?? ''} maxLength={50} />
        <AccessFields teamId={member.teamId} dataScope={member.dataScope} />
      </fieldset>

      {roles && (
        <fieldset disabled={!editable}>
          <legend className="mb-2 text-sm font-semibold">{t.roles}</legend>
          <div className="grid sm:grid-cols-2">
            {roles.map((role) => {
              const allowed = (!role.isOwnerRole || isOwner) && role.permissions.every(can);
              // A box they already hold stays sendable even when the editor could not grant it.
              return (
                <CheckboxField
                  key={role.id}
                  name="roles"
                  value={role.id}
                  label={roleName(role.name, locale)}
                  defaultChecked={assigned.has(role.id)}
                  disabled={!allowed && !assigned.has(role.id)}
                />
              );
            })}
          </div>
          {roleMissing && (
            <p role="alert" className="mt-2 text-xs font-semibold text-danger">
              {t.member.roleRequired}
            </p>
          )}
        </fieldset>
      )}

      <div className="flex flex-wrap gap-3 border-t border-ink/10 pt-5">
        {editable && (
          <GlassButton type="submit" disabled={save.busy} className="me-auto">
            {t.save}
          </GlassButton>
        )}
        {mayTouch && can('team.deactivate') && (
          <GlassButton
            variant="glass"
            disabled={act.busy}
            onClick={() => (active ? setConfirming('deactivate') : act.run(() => team.reactivate(id)))}
          >
            {active ? t.member.deactivate : t.member.reactivate}
          </GlassButton>
        )}
        {mayTouch && can('team.delete') && (
          <GlassButton variant="ghost" className="text-danger" onClick={() => setConfirming('remove')}>
            {t.member.remove}
          </GlassButton>
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          title={`${t.member[confirming]}: ${member.fullName}`}
          text={confirming === 'remove' ? t.member.removeText : t.member.deactivateText}
          confirmLabel={t.member[confirming]}
          busy={act.busy}
          error={act.error}
          onClose={() => setConfirming(undefined)}
          onConfirm={() =>
            act.run(() => (confirming === 'remove' ? team.remove(id) : team.deactivate(id)))
          }
        />
      )}
    </form>
  );
}

function Activity({ membershipId }: { membershipId: string }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const activity = useQuery(activityQuery(membershipId));
  return (
    <QueryView query={activity}>
      {(items) =>
        items.length === 0 ? (
          <p className="py-8 text-center text-ink-soft">{t.member.noActivity}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-ink/10">
            {items.map((entry) => (
              <li key={entry.id} className="py-3 text-sm">
                <bdi className="block font-medium">{entry.summary}</bdi>
                <span className="text-ink-soft">{formatDate(entry.occurredAtUtc, locale)}</span>
              </li>
            ))}
          </ol>
        )
      }
    </QueryView>
  );
}
