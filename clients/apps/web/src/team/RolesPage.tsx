import { useQueries } from '@tanstack/react-query';
import { GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Plus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { UpgradeCard } from '../portal/PlanGate';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { catalogQuery, rolesQuery } from './queries';
import { RoleEditor } from './RoleEditor';

const NEW_ROLE = 'new';

export function RolesPage() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, locked } = usePermissions();
  const closed = locked('custom_permissions');
  const [roles, catalog] = useQueries({ queries: [rolesQuery, catalogQuery] });
  const [selectedId, setSelectedId] = useState<string>();

  return (
    <QueryView query={roles}>
      {(items) => {
        const creating = selectedId === NEW_ROLE;
        const selected = creating
          ? undefined
          : (items.find((role) => role.id === selectedId) ?? items[0]);
        return (
          <div className="s-row s-rail">
            <GlassCard className="s-list p-3!">
              {can('roles.create') && !closed && (
                <GlassButton className="mb-2 justify-center!" onClick={() => setSelectedId(NEW_ROLE)}>
                  <Plus aria-hidden className="size-4" />
                  {t.roleEditor.newRole}
                </GlassButton>
              )}
              {items.map((role) => {
                const current = role.id === selected?.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => setSelectedId(role.id)}
                  >
                    <span className="min-w-0 flex-1 font-medium">
                      {roleName(role.name, locale)}
                      <small>{t.people(role.activeMembersCount)}</small>
                    </span>
                    {!role.isSystemDefault && (
                      <StatusPill tone="gold">{t.roleEditor.custom}</StatusPill>
                    )}
                  </button>
                );
              })}
            </GlassCard>
            <div className="s-stack">
              {closed && <UpgradeCard feature="custom_permissions" />}
              <QueryView query={catalog}>
                {(permissions) => (
                  <RoleEditor
                    // A fresh form for each role.
                    key={selected?.id ?? NEW_ROLE}
                    role={selected}
                    catalog={permissions}
                    onSaved={(role) => setSelectedId(role.id)}
                    onDeleted={() => setSelectedId(undefined)}
                  />
                )}
              </QueryView>
            </div>
          </div>
        );
      }}
    </QueryView>
  );
}
