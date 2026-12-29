import { Tabs } from '@base-ui/react/tabs';
import { useQuery } from '@tanstack/react-query';
import { MembershipStatus } from '@yallabroker/core';
import {
  DataTable,
  GlassButton,
  GlassCard,
  SegmentedTabs,
  StatusPill,
  TextField,
  useLocale,
} from '@yallabroker/ui';
import { UserPlus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { GroupsPanel } from './GroupsPanel';
import { InvitationsPanel } from './InvitationsPanel';
import { InviteDialog } from './InviteDialog';
import { MemberDialog } from './MemberDialog';
import { membersQuery } from './queries';

const TABS = ['members', 'invitations', 'groups'] as const;

export function TeamPage() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can } = usePermissions();
  const [inviting, setInviting] = useState(false);

  return (
    <GlassCard>
      <Tabs.Root defaultValue="members">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <SegmentedTabs
            label={t.tabs.label}
            options={TABS.map((value) => ({ value, label: t.tabs[value] }))}
          />
          {can('team.invite') && (
            <GlassButton onClick={() => setInviting(true)}>
              <UserPlus aria-hidden className="size-4" />
              {t.invite}
            </GlassButton>
          )}
        </div>
        <Tabs.Panel value="members">
          <MembersPanel />
        </Tabs.Panel>
        <Tabs.Panel value="invitations">
          <InvitationsPanel />
        </Tabs.Panel>
        <Tabs.Panel value="groups">
          <GroupsPanel />
        </Tabs.Panel>
      </Tabs.Root>
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </GlassCard>
  );
}

function MembersPanel() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string>();
  const members = useQuery({
    ...membersQuery(search),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="flex flex-col gap-5">
      <form
        role="search"
        aria-label={t.search}
        className="flex items-end gap-3"
        onSubmit={onFields<'search'>((fields) => setSearch(fields.search))}
      >
        <TextField name="search" type="search" label={t.search} className="max-w-md flex-1" />
        <GlassButton type="submit" variant="glass" className="h-12">
          {t.searchButton}
        </GlassButton>
      </form>
      <QueryView query={members} shape="table">
        {(items) =>
          items.length === 0 ? (
            <p className="py-10 text-center text-ink-soft">{t.noMembers}</p>
          ) : (
            <DataTable
              label={t.tabs.members}
              rows={items}
              rowKey={(row) => row.membershipId}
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
                { key: 'job', header: t.jobTitle, cell: (row) => row.jobTitle },
                {
                  key: 'role',
                  header: t.role,
                  cell: (row) => row.roles.map((role) => roleName(role.name, locale)).join(locale === 'ar' ? '، ' : ', '),
                },
                { key: 'team', header: t.team, cell: (row) => row.teamName ?? '–' },
                {
                  key: 'status',
                  header: t.status,
                  cell: (row) =>
                    row.status === MembershipStatus.Active ? (
                      <StatusPill tone="success">{t.active}</StatusPill>
                    ) : (
                      <StatusPill>{t.deactivated}</StatusPill>
                    ),
                },
                {
                  key: 'action',
                  header: t.action,
                  cell: (row) => (
                    <GlassButton
                      variant="glass"
                      size="sm"
                      aria-label={`${t.manage}: ${row.fullName}`}
                      onClick={() => setOpenId(row.membershipId)}
                    >
                      {t.manage}
                    </GlassButton>
                  ),
                },
              ]}
            />
          )
        }
      </QueryView>
      {openId && <MemberDialog membershipId={openId} onClose={() => setOpenId(undefined)} />}
    </div>
  );
}
