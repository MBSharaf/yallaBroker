import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { permissionsHandler, startApiServer } from '../test/server';
import { RequirePermission } from './permissions';
import { PortalHome } from './PortalHome';

const server = startApiServer();

describe('RequirePermission', () => {
  const page = <RequirePermission permission="team.view"><p>The team</p></RequirePermission>;

  it('shows the page to an employee who has the permission', async () => {
    server.use(permissionsHandler(['team.view']));
    renderApp(page);
    expect(screen.queryByText('The team')).not.toBeInTheDocument();
    expect(await screen.findByText('The team')).toBeInTheDocument();
  });

  it('explains the missing access instead of the page', async () => {
    server.use(permissionsHandler(['projects.view']));
    renderApp(page);
    expect(await screen.findByRole('heading', { name: 'You Do Not Have Access' })).toBeInTheDocument();
    expect(screen.queryByText('The team')).not.toBeInTheDocument();
  });
});

describe('PortalHome', () => {
  it.each([
    [['projects.view', 'marketplace.view'], '/portal/overview'],
    [['marketplace.view', 'team.view'], '/portal/brokerage'],
    [['team.view'], '/portal/team'],
    [[], '/account/security'],
  ])('opens the first page that %j may see', async (permissions, expected) => {
    server.use(permissionsHandler(permissions));
    renderApp(<PortalHome />, { path: '/portal' });
    expect(await screen.findByText(`Went to ${expected}`)).toBeInTheDocument();
  });
});
