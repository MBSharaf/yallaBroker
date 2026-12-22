import { useQuery } from '@tanstack/react-query';
import { formatDate, platformAdminApi } from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import {
  GlassButton,
  GlassCard,
  Notice,
  SelectField,
  StatusPill,
  TextField,
  useLocale,
} from '@yallabroker/ui';
import { KeyRound, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import {
  ADMIN_ROLES_KEY,
  ADMIN_STAFF_KEY,
  adminPermsCatalogQuery,
  adminRolesQuery,
} from './platformAdminQueries';

type Tab = 'staff' | 'roles';

export function AdminStaffPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = platformAdminCopy[locale].staff;
  const { can } = usePermissions();

  const [tab, setTab] = useState<Tab>('staff');

  // New Admin form
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [roleName, setRoleName] = useState('Platform Admin');
  const [password, setPassword] = useState('');

  // New Role form
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([
    'platform.analytics.view',
    'platform.audit.view',
  ]);

  const staffQuery = useQuery({
    queryKey: ADMIN_STAFF_KEY,
    queryFn: () => platformAdminApi.staff({ pageSize: 50 }),
  });

  const rolesQuery = useQuery(adminRolesQuery);
  const catalogQuery = useQuery({
    ...adminPermsCatalogQuery,
    enabled: tab === 'roles',
  });

  const createStaff = useAction(
    () => platformAdminApi.createStaff({ email, fullName, platformRole: roleName, password }),
    {
      done: t.createAdmin,
      refresh: [ADMIN_STAFF_KEY, ADMIN_ROLES_KEY],
      onDone: () => {
        setEmail('');
        setFullName('');
        setPassword('');
      },
    },
  );

  const updateStaffRole = useAction(
    ({ userId, nextRole }: { userId: string; nextRole: string }) =>
      platformAdminApi.updateStaffRole(userId, nextRole),
    { refresh: [ADMIN_STAFF_KEY, ADMIN_ROLES_KEY] },
  );

  const toggleStaffStatus = useAction(
    ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      platformAdminApi.setStaffStatus(userId, isActive),
    { refresh: [ADMIN_STAFF_KEY] },
  );

  const createRole = useAction(
    () =>
      platformAdminApi.createRole({
        name: newRoleName,
        description: newRoleDesc,
        permissions: selectedPerms,
      }),
    {
      done: t.createRole,
      refresh: [ADMIN_ROLES_KEY],
      onDone: () => {
        setNewRoleName('');
        setNewRoleDesc('');
      },
    },
  );

  const deleteRole = useAction((roleId: string) => platformAdminApi.deleteRole(roleId), {
    refresh: [ADMIN_ROLES_KEY],
  });

  const togglePerm = (key: string) => {
    setSelectedPerms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleCreateAdmin = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !fullName.trim() || !password) return;
    createStaff.run();
  };

  const handleCreateRole = (e: FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim() || selectedPerms.length === 0) return;
    createRole.run();
  };

  const roleOptions = (rolesQuery.data ?? []).map((r) => ({ value: r.name, label: r.name }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
            tab === 'staff'
              ? 'spatial-pill-mint shadow-xs'
              : 'border border-hairline bg-surface text-ink-soft hover:text-ink'
          }`}
        >
          <Users aria-hidden className="size-3.5" />
          {t.staffTab}
        </button>
        <button
          type="button"
          onClick={() => setTab('roles')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
            tab === 'roles'
              ? 'spatial-pill-mint shadow-xs'
              : 'border border-hairline bg-surface text-ink-soft hover:text-ink'
          }`}
        >
          <KeyRound aria-hidden className="size-3.5" />
          {t.rolesTab}
        </button>
      </div>

      {(createStaff.error ||
        updateStaffRole.error ||
        toggleStaffStatus.error ||
        createRole.error ||
        deleteRole.error) && (
        <Notice tone="danger">
          {createStaff.error ||
            updateStaffRole.error ||
            toggleStaffStatus.error ||
            createRole.error ||
            deleteRole.error}
        </Notice>
      )}

      {tab === 'staff' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {can('platform.users.manage') && (
            <GlassCard>
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-ink">
                <UserPlus aria-hidden className="size-4 text-emerald-deep" />
                {t.addAdmin}
              </h2>
              <form onSubmit={handleCreateAdmin} className="flex flex-col gap-3">
                <TextField label={t.fullName} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <TextField label={t.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" required />
                <SelectField
                  label={t.role}
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  options={
                    roleOptions.length > 0
                      ? roleOptions
                      : [{ value: 'Platform Admin', label: 'Platform Admin' }]
                  }
                />
                <TextField
                  label={t.password}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  dir="ltr"
                  required
                />
                <GlassButton type="submit" size="sm" disabled={createStaff.busy}>
                  {t.createAdmin}
                </GlassButton>
              </form>
            </GlassCard>
          )}

          <GlassCard className="xl:col-span-2">
            <QueryView query={staffQuery}>
              {(page) => (
                <div className="divide-y divide-hairline">
                  {page.items.map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-extrabold text-ink">{member.fullName}</p>
                          <StatusPill tone={member.isActive ? 'success' : 'neutral'}>
                            {member.isActive ? t.active : t.inactive}
                          </StatusPill>
                          {member.mfaEnabled && (
                            <StatusPill tone="success">
                              <ShieldCheck aria-hidden className="size-3" />
                              MFA
                            </StatusPill>
                          )}
                        </div>
                        <p className="text-xs text-ink-soft" dir="ltr">
                          {member.email}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {member.lastLoginAtUtc
                            ? formatDate(member.lastLoginAtUtc, locale)
                            : formatDate(member.createdAtUtc, locale)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {can('platform.users.manage') && roleOptions.length > 0 ? (
                          <select
                            aria-label={`${t.role}: ${member.fullName}`}
                            value={member.platformRole}
                            onChange={(e) =>
                              updateStaffRole.run({ userId: member.id, nextRole: e.target.value })
                            }
                            className="rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs font-bold text-ink"
                          >
                            {roleOptions.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <StatusPill tone="neutral">{member.platformRole}</StatusPill>
                        )}

                        {can('platform.users.manage') && (
                          <GlassButton
                            size="sm"
                            variant="glass"
                            disabled={toggleStaffStatus.busy}
                            onClick={() =>
                              toggleStaffStatus.run({ userId: member.id, isActive: !member.isActive })
                            }
                          >
                            {member.isActive ? t.deactivate : t.reactivate}
                          </GlassButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </QueryView>
          </GlassCard>
        </div>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {can('platform.roles.manage') && (
            <GlassCard>
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-ink">
                <KeyRound aria-hidden className="size-4 text-emerald-deep" />
                {t.newRole}
              </h2>
              <form onSubmit={handleCreateRole} className="flex flex-col gap-3">
                <TextField label={t.roleName} value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} required />
                <TextField label={t.roleDesc} value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} />
                <p className="text-xs font-bold text-ink-soft">{t.permissionsLabel}</p>
                <div className="max-h-72 overflow-y-auto rounded-2xl border border-hairline bg-surface-muted/50 p-3">
                  <div className="flex flex-col gap-2">
                    {(catalogQuery.data ?? []).map((perm) => (
                      <label key={perm.key} className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={selectedPerms.includes(perm.key)}
                          onChange={() => togglePerm(perm.key)}
                          className="size-4 accent-emerald-deep"
                        />
                        <span>{ar ? perm.displayNameAr : perm.displayNameEn}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <GlassButton
                  type="submit"
                  size="sm"
                  disabled={createRole.busy || selectedPerms.length === 0}
                >
                  {t.createRole}
                </GlassButton>
              </form>
            </GlassCard>
          )}

          <div className="flex flex-col gap-4 xl:col-span-2">
            <QueryView query={rolesQuery}>
              {(roles) =>
                roles.map((r) => (
                  <GlassCard key={r.id} className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-ink">{r.name}</h3>
                          {r.isSuperAdmin ? (
                            <StatusPill tone="success">{t.superBadge}</StatusPill>
                          ) : r.isSystemRole ? (
                            <StatusPill tone="neutral">{t.systemBadge}</StatusPill>
                          ) : null}
                          <StatusPill tone="gold">{t.assignedCount(r.assignedAdminsCount)}</StatusPill>
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">{r.description}</p>
                      </div>

                      {can('platform.roles.manage') && !r.isSystemRole && !r.isSuperAdmin && (
                        <GlassButton
                          size="sm"
                          variant="glass"
                          disabled={deleteRole.busy || r.assignedAdminsCount > 0}
                          onClick={() => deleteRole.run(r.id)}
                        >
                          <Trash2 aria-hidden className="size-3.5 text-danger" />
                          {t.deleteRole}
                        </GlassButton>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {r.permissions.map((key) => (
                        <span
                          key={key}
                          className="rounded-full bg-surface-muted px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink-soft"
                          dir="ltr"
                        >
                          {key}
                        </span>
                      ))}
                    </div>
                  </GlassCard>
                ))
              }
            </QueryView>
          </div>
        </div>
      )}
    </div>
  );
}
