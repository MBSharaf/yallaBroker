import { useQuery } from '@tanstack/react-query';
import { formatAgo, team } from '@yallabroker/core';
import { DataTable, GlassButton, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { invitationsQuery, TEAM_KEY } from './queries';

export function InvitationsPanel() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can } = usePermissions();
  const invitations = useQuery(invitationsQuery);
  const resend = useAction(team.resendInvitation, { done: t.invited, refresh: [TEAM_KEY] });
  const cancel = useAction(team.cancelInvitation, { done: t.inviteCancelled, refresh: [TEAM_KEY] });
  const error = resend.error ?? cancel.error;

  return (
    <QueryView query={invitations}>
      {(items) =>
        items.length === 0 ? (
          <p className="py-10 text-center text-ink-soft">{t.noInvitations}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {error && <Notice tone="danger">{error}</Notice>}
            <DataTable
              label={t.tabs.invitations}
              rows={items}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: 'name',
                  header: t.name,
                  cell: (row) => (
                    <>
                      <p className="font-semibold">{row.fullName}</p>
                      <p className="text-ink-soft">
                        <bdi dir="ltr">{row.email}</bdi>
                      </p>
                    </>
                  ),
                },
                { key: 'role', header: t.role, cell: (row) => roleName(row.roleName, locale) },
                {
                  key: 'expires',
                  header: t.expires,
                  cell: (row) =>
                    Date.parse(row.expiresAtUtc) < invitations.dataUpdatedAt ? (
                      <StatusPill tone="danger">{t.expired}</StatusPill>
                    ) : (
                      formatAgo(row.expiresAtUtc, locale)
                    ),
                },
                {
                  key: 'actions',
                  header: t.action,
                  cell: (row) =>
                    can('team.invite') && (
                      <span className="flex justify-end gap-2">
                        <GlassButton variant="glass" size="sm" disabled={resend.busy} onClick={() => resend.run(row.id)}>
                          {t.resend}
                        </GlassButton>
                        <GlassButton variant="ghost" size="sm" className="text-danger" disabled={cancel.busy} onClick={() => cancel.run(row.id)}>
                          {t.cancelInvite}
                        </GlassButton>
                      </span>
                    ),
                },
              ]}
            />
          </div>
        )
      }
    </QueryView>
  );
}
