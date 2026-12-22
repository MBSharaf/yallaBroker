import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataScope, MembershipStatus, type MemberDetail } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, problem, startApiServer } from '../test/server';
import { OverridesForm } from './OverridesForm';
import { TeamPage } from './TeamPage';

const server = startApiServer();
const MEMBER: MemberDetail = {
  membershipId: 'm-1', userId: 'u-2', email: 'karim@example.com', fullName: 'Karim Adel', phoneNumber: null, jobTitle: 'Sales Agent',
  teamId: null, teamName: null, dataScope: DataScope.Own, isCompanyOwner: false, status: MembershipStatus.Active,
  joinedAtUtc: '2026-12-01T00:00:00Z', roles: [{ id: 'r-1', name: 'Sales Agent', isOwnerRole: false } as MemberDetail['roles'][number]],
  permissionOverrides: [], effectivePermissions: [],
};

describe('TeamPage', () => {
  it('searches on the server and says when nobody matches', async () => {
    server.use(
      permissionsHandler(['team.view']),
      http.get(apiPath('/team/members'), ({ request }) =>
        HttpResponse.json(new URL(request.url).searchParams.get('search') ? [] : [MEMBER]),
      ),
    );
    renderApp(<TeamPage />);
    expect((await screen.findAllByText('Karim Adel'))[0]).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Invite/ })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by name, email or job title' }), 'nobody');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Nobody matches this search.')).toBeInTheDocument();
  });
});

describe('OverridesForm', () => {
  const catalog = http.get(apiPath('/team/permissions/catalog'), () =>
    HttpResponse.json([
      { key: 'posts.view', module: 'posts', displayNameEn: 'See posts', displayNameAr: 'عرض المنشورات' },
      { key: 'billing.manage', module: 'billing', displayNameEn: 'Manage billing', displayNameAr: 'إدارة الفواتير' },
    ]),
  );
  const SAVE = apiPath('/team/members/m-1/permission-overrides');

  it('sends only the exceptions, and lets nobody give what they do not have', async () => {
    let sent: unknown;
    server.use(
      catalog,
      permissionsHandler(['posts.view']),
      http.put(SAVE, async ({ request }) => { sent = await request.json(); return HttpResponse.json(MEMBER); }),
    );
    renderApp(<OverridesForm member={MEMBER} />);
    await waitFor(() => expect(screen.getByLabelText('See posts')).toBeEnabled());
    expect(screen.getByLabelText('Manage billing')).toBeDisabled();

    await userEvent.selectOptions(screen.getByLabelText('See posts'), 'Block');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toEqual({ overrides: [{ permissionKey: 'posts.view', isGranted: false }] }));
  });

  it('shows why the server refused the change', async () => {
    server.use(catalog, permissionsHandler(['posts.view']), http.put(SAVE, () => problem(403, 'PRIVILEGE_ESCALATION_BLOCKED')));
    renderApp(<OverridesForm member={MEMBER} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('You cannot give access that you do not have yourself.')).toBeInTheDocument();
  });

  it('does not let an employee change an owner', async () => {
    server.use(catalog, permissionsHandler(['posts.view']));
    renderApp(<OverridesForm member={{ ...MEMBER, isCompanyOwner: true }} />);
    expect(await screen.findByLabelText('See posts')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
