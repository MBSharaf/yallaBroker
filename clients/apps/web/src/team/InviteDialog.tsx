import { useQuery } from '@tanstack/react-query';
import { team } from '@yallabroker/core';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { AccessFields } from './AccessFields';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { rolesQuery, TEAM_KEY } from './queries';

type FieldName = 'fullName' | 'email' | 'jobTitle' | 'roleId' | 'teamId' | 'dataScope';

export function InviteDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner } = usePermissions();
  const roles = useQuery({ ...rolesQuery, enabled: can('roles.view') }).data ?? [];
  const invite = useAction(team.invite, { done: t.invited, refresh: [TEAM_KEY], onDone: onClose });
  // Roles above the inviter's own access would be refused, so they are not offered.
  const offered = roles.filter(
    (role) => (!role.isOwnerRole || isOwner) && role.permissions.every(can),
  );

  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.inviteTitle} description={t.inviteText}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<FieldName>((fields) =>
          invite.run({
            ...fields,
            teamId: fields.teamId || null,
            dataScope: Number(fields.dataScope),
          }),
        )}
      >
        {invite.error && <Notice tone="danger">{invite.error}</Notice>}
        <TextField name="fullName" label={t.name} maxLength={200} required />
        <TextField name="email" type="email" dir="ltr" label={t.email} maxLength={256} required />
        <TextField name="jobTitle" label={t.jobTitle} maxLength={150} required />
        <SelectField
          name="roleId"
          label={t.role}
          required
          options={offered.map((role) => ({ value: role.id, label: roleName(role.name, locale) }))}
        />
        <AccessFields />
        <GlassButton type="submit" disabled={invite.busy || offered.length === 0}>
          {t.sendInvite}
        </GlassButton>
      </form>
    </Modal>
  );
}
