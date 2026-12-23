import { useQuery } from '@tanstack/react-query';
import { platformAdminApi } from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import { CheckboxField, DataTable, GlassButton, GlassCard, GlassSwitch, Lines, Modal, Notice, SelectField, StatusPill, TextField, useLocale, Who } from '@yallabroker/ui';
import { Plus, Trash2 } from '@yallabroker/ui/icons';
import { useState, type FormEvent } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { adminHomeCopy } from './copy';
import {
  ADMIN_ROLES_KEY,
  ADMIN_STAFF_KEY,
  adminPermsCatalogQuery,
  adminRolesQuery,
  adminStaffQuery,
} from './platformAdminQueries';

type Tab = 'staff' | 'roles';

export function AdminStaffPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = platformAdminCopy[locale].staff;
  const own = adminHomeCopy[locale];
  const me = useUser();
  const { can } = usePermissions();

  const [tab, setTab] = useState<Tab>('staff');
  const [adding, setAdding] = useState(false);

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

  const staffQuery = useQuery(adminStaffQuery);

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
        setAdding(false);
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
        setAdding(false);
        setNewRoleName('');
        setNewRoleDesc('');
      },
    },
  );

  const resetMfa = useAction((userId: string) => platformAdminApi.resetStaffMfa(userId), { done: own.mfaResetDone, refresh: [ADMIN_STAFF_KEY] });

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

  const manageUsers = can('platform.users.manage');
  const manageRoles = can('platform.roles.manage');
  const error = updateStaffRole.error ?? toggleStaffStatus.error ?? resetMfa.error ?? deleteRole.error;
  const nameOf = (key: string) => {
    const item = catalogQuery.data?.find((entry) => entry.key === key);
    return item ? (ar ? item.displayNameAr : item.displayNameEn) : key;
  };

  return (
    <div className="s-row">
      <div className="s-hd mb-0">
        <div className="s-chips">
          {([['staff', t.staffTab], ['roles', t.rolesTab]] as const).map(([id, label]) => (
            <button key={id} type="button" className="s-pill" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {(tab === 'staff' ? manageUsers : manageRoles) && (
          <GlassButton onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-4" />
            {tab === 'staff' ? own.invite : t.newRole}
          </GlassButton>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}

      {tab === 'staff' && (
        <div className="s-row s-g53">
          <GlassCard className="self-start">
            <h2 className="s-h2 mb-2">{t.staffTab}</h2>
            <QueryView query={staffQuery}>
              {(page) => (
                <DataTable
                  label={t.staffTab}
                  rows={page.items}
                  rowKey={(member) => member.id}
                  columns={[
                    {
                      key: 'person',
                      header: own.person,
                      cell: (member) => (
                        <Who name={member.fullName}>
                          <span className="s-sub block wrap-anywhere"><bdi dir="ltr">{member.email}</bdi></span>
                        </Who>
                      ),
                    },
                    {
                      key: 'job',
                      header: own.job,
                      cell: (member) =>
                        manageUsers && roleOptions.length > 0 ? (
                          <select
                            aria-label={`${t.role}: ${member.fullName}`}
                            value={member.platformRole}
                            onChange={(event) => updateStaffRole.run({ userId: member.id, nextRole: event.target.value })}
                            className="max-w-44 cursor-pointer rounded-full border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                          >
                            {roleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                          </select>
                        ) : (
                          member.platformRole
                        ),
                    },
                    {
                      key: 'mfa',
                      header: own.mfa,
                      cell: (member) =>
                        member.mfaEnabled && manageUsers && member.id !== me.userId ? (
                          <GlassButton size="sm" variant="glass" disabled={resetMfa.busy} aria-label={own.mfaReset(member.fullName)} onClick={() => resetMfa.run(member.id)}>
                            {own.mfaResetShort}
                          </GlassButton>
                        ) : (
                          <StatusPill tone={member.mfaEnabled ? 'success' : 'danger'}>{member.mfaEnabled ? own.mfaOn : own.mfaOff}</StatusPill>
                        ),
                    },
                    {
                      key: 'account',
                      header: own.account,
                      cell: (member) =>
                        manageUsers ? (
                          <GlassSwitch
                            aria-label={own.accountOf(member.fullName)}
                            checked={member.isActive}
                            disabled={toggleStaffStatus.busy}
                            onCheckedChange={(isActive) => toggleStaffStatus.run({ userId: member.id, isActive })}
                          />
                        ) : (
                          <StatusPill tone={member.isActive ? 'success' : 'neutral'}>{member.isActive ? t.active : t.inactive}</StatusPill>
                        ),
                    },
                  ]}
                />
              )}
            </QueryView>
          </GlassCard>
          <GlassCard className="self-start">
            <h2 className="s-h2 mb-3">{own.everyoneDoes}</h2>
            <Lines ruled items={(rolesQuery.data ?? []).map((role) => ({ label: role.name, value: own.can(role.permissions.length) }))} />
            <p className="s-note mt-4">{own.noTouch}</p>
          </GlassCard>
        </div>
      )}

      {tab === 'roles' && (
        <QueryView query={rolesQuery}>
          {(roles) => (
            <div className="s-row s-g2">
              {roles.map((role) => (
                <GlassCard key={role.id} className="flex flex-col gap-3">
                  <div className="s-hd mb-0">
                    <div className="min-w-0">
                      <h3 className="s-h2">{role.name}</h3>
                      <p className="s-sub">{t.assignedCount(role.assignedAdminsCount)}</p>
                    </div>
                    {role.isSuperAdmin ? <StatusPill tone="vip">{t.superBadge}</StatusPill> : role.isSystemRole ? <StatusPill>{t.systemBadge}</StatusPill> : null}
                    {manageRoles && !role.isSystemRole && !role.isSuperAdmin && (
                      <GlassButton size="sm" variant="glass" className="text-danger" aria-label={`${t.deleteRole}: ${role.name}`} disabled={deleteRole.busy || role.assignedAdminsCount > 0} onClick={() => deleteRole.run(role.id)}>
                        <Trash2 aria-hidden className="size-4" />
                      </GlassButton>
                    )}
                  </div>
                  {role.description && <p className="text-sm">{role.description}</p>}
                  <details className="text-sm">
                    <summary className="cursor-pointer font-medium">{own.whatItDoes} ({role.permissions.length})</summary>
                    <ul className="mt-2 grid gap-1 ps-4 text-ink-soft">
                      {role.permissions.map((key) => <li key={key}>{nameOf(key)}</li>)}
                    </ul>
                  </details>
                </GlassCard>
              ))}
            </div>
          )}
        </QueryView>
      )}

      {adding && tab === 'staff' && (
        <Modal open size="wide" onClose={() => setAdding(false)} closeLabel={own.cancel} title={t.addAdmin}>
          <form onSubmit={handleCreateAdmin} className="grid gap-4 sm:grid-cols-2">
            {createStaff.error && <div className="sm:col-span-2"><Notice tone="danger">{createStaff.error}</Notice></div>}
            <TextField label={t.fullName} value={fullName} onChange={(event) => setFullName(event.target.value)} required />
            <TextField label={t.email} type="email" value={email} onChange={(event) => setEmail(event.target.value)} dir="ltr" required />
            <SelectField
              label={t.role}
              value={roleName}
              onChange={(event) => setRoleName(event.target.value)}
              options={roleOptions.length > 0 ? roleOptions : [{ value: 'Platform Admin', label: 'Platform Admin' }]}
            />
            <TextField label={t.password} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} dir="ltr" required />
            <GlassButton type="submit" disabled={createStaff.busy} className="justify-self-start">{t.createAdmin}</GlassButton>
          </form>
        </Modal>
      )}

      {adding && tab === 'roles' && (
        <Modal open size="wide" onClose={() => setAdding(false)} closeLabel={own.cancel} title={t.newRole}>
          <form onSubmit={handleCreateRole} className="grid gap-4">
            {createRole.error && <Notice tone="danger">{createRole.error}</Notice>}
            <TextField label={t.roleName} value={newRoleName} onChange={(event) => setNewRoleName(event.target.value)} required />
            <TextField label={t.roleDesc} value={newRoleDesc} onChange={(event) => setNewRoleDesc(event.target.value)} />
            <fieldset>
              <legend className="s-sub mb-2">{t.permissionsLabel}</legend>
              <div className="grid max-h-72 gap-x-4 overflow-y-auto rounded-panel bg-surface-muted p-3 sm:grid-cols-2">
                {(catalogQuery.data ?? []).map((item) => (
                  <CheckboxField key={item.key} label={ar ? item.displayNameAr : item.displayNameEn} checked={selectedPerms.includes(item.key)} onChange={() => togglePerm(item.key)} />
                ))}
              </div>
            </fieldset>
            <GlassButton type="submit" disabled={createRole.busy || selectedPerms.length === 0} className="justify-self-start">{t.createRole}</GlassButton>
          </form>
        </Modal>
      )}
    </div>
  );
}
