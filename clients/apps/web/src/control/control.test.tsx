import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActorType, CompanyType, MembershipStatus, UnitHoldStatus, type CurrentUser, type FollowUp, type UnitHold } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnnouncementBar } from '../portal/AnnouncementBar';
import { AreaLayout } from '../portal/PortalLayout';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, problem, startApiServer } from '../test/server';
import { COMPANY_USER } from '../test/user';
import { ClientRulesButton } from './ClientRulesButton';
import { MyFollowUps } from './FollowUps';
import { HoldsPage } from './HoldsPage';
import { MoveClientsButton } from './MoveClientsButton';

let user: CurrentUser = COMPANY_USER;
vi.mock('../session/session', async (original) => ({ ...(await original<object>()), useUser: () => user }));

const server = startApiServer();
beforeEach(() => {
  user = COMPANY_USER;
  localStorage.removeItem('yb-closed-announcements');
});

const HOLD: UnitHold = {
  id: 'h-1', developerName: 'Palm Homes', brokerageTenantId: 'b-1', brokerageName: 'Nile Brokers', requestedByName: 'Karim Adel', projectId: 'p-1', projectName: 'Palm East',
  unitId: 'u-1', unitCode: 'A-101', leadId: null, customerFullName: 'Mona Fathy', hours: 24, note: null, status: UnitHoldStatus.Requested, decisionReason: null, decidedByName: null,
  requestedAtUtc: '2026-12-23T10:00:00Z', endsAtUtc: null,
};

describe('HoldsPage', () => {
  it('lets a developer refuse with a reason, and shows an approval that came too late', async () => {
    let hold = HOLD;
    const sent: unknown[] = [];
    server.use(
      permissionsHandler(['units.view', 'units.status.edit']),
      http.get(apiPath('/crm/unit-holds'), () => HttpResponse.json([hold])),
      http.post(apiPath('/crm/unit-holds/h-1/decision'), async ({ request }) => {
        const body = (await request.json()) as { approve: boolean; reason?: string };
        sent.push(body);
        if (body.approve) return problem(409, 'UNIT_ALREADY_LOCKED');
        hold = { ...HOLD, status: UnitHoldStatus.Refused, decisionReason: body.reason ?? null };
        return HttpResponse.json(hold);
      }),
    );
    renderApp(<HoldsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Hold it' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Refuse' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Sold tomorrow');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Refuse' }));
    expect(await screen.findByText('Sold tomorrow')).toBeInTheDocument();
    expect(sent).toEqual([{ approve: true }, { approve: false, reason: 'Sold tomorrow' }]);
    expect(screen.queryByRole('button', { name: 'Hold it' })).not.toBeInTheDocument();
  });

  it('lets a brokerage cancel its own request, and never answer it', async () => {
    user = { ...COMPANY_USER, companyType: CompanyType.Brokerage };
    server.use(permissionsHandler(['pipeline.leads.view', 'pipeline.leads.create']), http.get(apiPath('/crm/unit-holds'), () => HttpResponse.json([HOLD])));
    renderApp(<HoldsPage />);
    expect(await screen.findByRole('button', { name: 'Cancel the request' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hold it' })).not.toBeInTheDocument();
  });
});

describe('ClientRulesButton', () => {
  it('shows the current rules and saves new ones', async () => {
    let saved: unknown;
    server.use(
      http.get(apiPath('/crm/client-rules'), () => HttpResponse.json({ protectionDays: 90, responseHours: 12 })),
      http.put(apiPath('/crm/client-rules'), async ({ request }) => HttpResponse.json((saved = await request.json()) as object)),
    );
    renderApp(<ClientRulesButton />);
    await userEvent.click(screen.getByRole('button', { name: 'Client rules' }));
    const days = await screen.findByLabelText('Protect a client for (days)');
    expect(days).toHaveValue(90);
    await userEvent.clear(days);
    await userEvent.type(days, '30');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toEqual({ protectionDays: 30, responseHours: 12 }));
  });
});

describe('MoveClientsButton', () => {
  it('moves the clients of an employee who left to an active one only', async () => {
    let sent: unknown;
    const member = (userId: string, fullName: string, status: number) => ({ membershipId: userId, userId, fullName, status, roles: [] });
    server.use(
      http.get(apiPath('/team/members'), () => HttpResponse.json([member('u-1', 'Samir', MembershipStatus.Deactivated), member('u-2', 'Hana', MembershipStatus.Active)])),
      http.post(apiPath('/crm/clients/move'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ clients: 3, deals: 1 });
      }),
    );
    renderApp(<MoveClientsButton leads={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Move clients' }));
    const to = await screen.findByLabelText('To');
    await within(to).findByRole('option', { name: 'Hana' });
    expect(within(to).queryByRole('option', { name: /Samir/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('From'), 'u-1');
    await userEvent.selectOptions(to, 'u-2');
    await userEvent.click(screen.getByRole('button', { name: 'Move all clients' }));
    expect(await screen.findByText('Moved 3 clients and 1 deals.')).toBeInTheDocument();
    expect(sent).toEqual({ fromUserId: 'u-1', toUserId: 'u-2' });
  });
});

describe('MyFollowUps', () => {
  it('marks a late reminder and takes it away when it is done', async () => {
    let items: Partial<FollowUp>[] = [{ id: 'f-1', leadId: 'l-1', title: 'Call Mona', customerFullName: 'Mona Fathy', dueAtUtc: '2020-01-01T00:00:00Z', doneAtUtc: null }];
    server.use(
      http.get(apiPath('/crm/follow-ups'), () => HttpResponse.json(items)),
      http.post(apiPath('/crm/follow-ups/f-1/done'), () => {
        const [first] = items;
        items = [];
        return HttpResponse.json(first);
      }),
    );
    renderApp(<MyFollowUps linkTo={(id) => `/clients/${id}`} />);
    expect(await screen.findByText('Overdue')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mona Fathy' })).toHaveAttribute('href', '/clients/l-1');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByText('Call Mona')).not.toBeInTheDocument());
  });
});

describe('AnnouncementBar', () => {
  it('stays closed after the reader closes it', async () => {
    server.use(http.get(apiPath('/announcements/active'), () => HttpResponse.json([{ id: 'a-1', titleEn: 'Maintenance tonight', titleAr: 'صيانة', bodyEn: 'From 2 to 3 am.', bodyAr: '…', severity: 3 }])));
    const first = renderApp(<AnnouncementBar />);
    await userEvent.click(await screen.findByRole('button', { name: 'Hide: Maintenance tonight' }));
    expect(screen.queryByText('Maintenance tonight')).not.toBeInTheDocument();
    first.unmount();
    renderApp(<AnnouncementBar />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Maintenance tonight')).not.toBeInTheDocument();
  });
});

describe('an admin without two-step sign-in', () => {
  it('is sent to the page that turns it on', async () => {
    user = { ...COMPANY_USER, actorType: ActorType.PlatformAdmin, companyId: null, companyType: CompanyType.Platform, companyStatus: null, mustSetUpMfa: true };
    server.use(permissionsHandler(['platform.companies.view']));
    renderApp(<AreaLayout />, { path: '/admin' });
    expect(await screen.findByText('Went to /account/security')).toBeInTheDocument();
  });
});
