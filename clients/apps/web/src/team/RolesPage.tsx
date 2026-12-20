import { useQueries } from '@tanstack/react-query';
import { GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { clsx } from 'clsx';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { catalogQuery, rolesQuery } from './queries';
import { RoleEditor } from './RoleEditor';

const NEW_ROLE = 'new';

export function RolesPage() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can } = usePermissions();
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
          <div className="grid items-start gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
            <GlassCard className="flex flex-col gap-2 p-4">
              {can('roles.create') && (
                <GlassButton className="mb-2" onClick={() => setSelectedId(NEW_ROLE)}>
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
                    aria-pressed={current}
                    onClick={() => setSelectedId(role.id)}
                    className={clsx(
                      'flex cursor-pointer items-center justify-between gap-3 rounded-btn border px-4 py-3 text-start text-sm transition-colors',
                      current
                        ? 'border-emerald-deep/40 bg-mint-tint/50'
                        : 'border-transparent hover:bg-mint-tint/30',
                    )}
                  >
                    <span>
                      <span className="block font-semibold">{roleName(role.name, locale)}</span>
                      <span className="block text-xs text-ink-soft">
                        {t.people(role.activeMembersCount)} ·{' '}
                        {t.roleEditor.permissions(role.permissions.length)}
                      </span>
                    </span>
                    {!role.isSystemDefault && (
                      <StatusPill tone="gold">{t.roleEditor.custom}</StatusPill>
                    )}
                  </button>
                );
              })}
            </GlassCard>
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
        );
      }}
    </QueryView>
  );
}
