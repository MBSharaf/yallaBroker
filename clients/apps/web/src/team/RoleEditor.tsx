import { team, type PermissionItem, type Role, type RoleInput } from '@yallabroker/core';
import { CheckboxField, GlassButton, GlassCard, Notice, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { ConfirmDialog } from './ConfirmDialog';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { groupByModule } from './groupByModule';
import { TEAM_KEY } from './queries';

interface RoleEditorProps {
  /** Left out to create a role. */
  role?: Role;
  catalog: PermissionItem[];
  onSaved: (role: Role) => void;
  onDeleted: () => void;
}

export function RoleEditor({ role, catalog, onSaved, onDeleted }: RoleEditorProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner, locked } = usePermissions();
  const closed = locked('custom_permissions');
  const [granted, setGranted] = useState<ReadonlySet<string>>(() => new Set(role?.permissions));
  const [deleting, setDeleting] = useState(false);

  const save = useAction(
    (input: RoleInput) => (role ? team.updateRole(role.id, input) : team.createRole(input)),
    { done: t.saved, refresh: [TEAM_KEY, ['my-permissions']], onDone: onSaved },
  );
  const remove = useAction(() => team.deleteRole(role?.id ?? ''), {
    done: t.roleEditor.deleted,
    refresh: [TEAM_KEY],
    onDone: onDeleted,
  });

  // The API refuses changes to a role that holds more than the editor does.
  const editable = !closed && (role
    ? can('roles.edit') && (!role.isOwnerRole || isOwner) && role.permissions.every(can)
    : can('roles.create'));

  const toggle = (keys: string[], on: boolean) =>
    setGranted((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  return (
    <GlassCard>
      <form
        className="flex flex-col gap-6"
        onSubmit={onFields<'name' | 'description'>(({ name, description }) =>
          save.run({
            // A ready-made role is shown translated, but keeps its stored name unless it is renamed.
            name: role && name === roleName(role.name, locale) ? role.name : name,
            description,
            permissions: [...granted],
          }),
        )}
      >
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        {!editable && !closed && <Notice tone="gold">{t.roleEditor.readOnly}</Notice>}
        <fieldset disabled={!editable} className="grid gap-5 sm:grid-cols-2">
          <TextField
            name="name"
            label={t.roleEditor.name}
            defaultValue={role ? roleName(role.name, locale) : ''}
            minLength={2}
            maxLength={120}
            required
          />
          <TextField
            name="description"
            label={t.roleEditor.description}
            defaultValue={role?.description}
            maxLength={500}
          />
        </fieldset>

        <div className="grid gap-5 lg:grid-cols-2">
          {groupByModule(catalog).map(([module, permissions]) => {
            const grantable = permissions.map(({ key }) => key).filter(can);
            const all = grantable.length > 0 && grantable.every((key) => granted.has(key));
            return (
              <fieldset
                key={module}
                disabled={!editable}
                className="rounded-panel border border-hairline bg-surface p-4"
              >
                <legend className="sr-only">{t.modules[module] ?? module}</legend>
                <div className="mb-1 flex items-center justify-between">
                  <span aria-hidden className="px-2 text-sm font-semibold">
                    {t.modules[module] ?? module}
                  </span>
                  <CheckboxField
                    label={t.roleEditor.selectAll}
                    checked={all}
                    disabled={grantable.length === 0}
                    onChange={(event) => toggle(grantable, event.target.checked)}
                  />
                </div>
                {permissions.map((permission) => (
                  <CheckboxField
                    key={permission.key}
                    label={locale === 'ar' ? permission.displayNameAr : permission.displayNameEn}
                    hint={can(permission.key) ? undefined : t.roleEditor.notYours}
                    checked={granted.has(permission.key)}
                    disabled={!can(permission.key)}
                    onChange={(event) => toggle([permission.key], event.target.checked)}
                  />
                ))}
              </fieldset>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3">
          {editable && (
            <GlassButton type="submit" disabled={save.busy}>
              {t.save}
            </GlassButton>
          )}
          {role && !role.isOwnerRole && can('roles.delete') && (
            <GlassButton variant="ghost" className="text-danger" onClick={() => setDeleting(true)}>
              {t.delete}
            </GlassButton>
          )}
        </div>
      </form>
      {deleting && role && (
        <ConfirmDialog
          title={`${t.delete}: ${roleName(role.name, locale)}`}
          text={t.roleEditor.deleteText}
          confirmLabel={t.delete}
          busy={remove.busy}
          error={remove.error}
          onClose={() => setDeleting(false)}
          onConfirm={() => remove.run()}
        />
      )}
    </GlassCard>
  );
}
