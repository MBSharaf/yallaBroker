import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CompanyType, MembershipStatus, PriceApprovalStatus, type CommissionObjection, type CurrentUser, type PriceApproval, type SalesTarget, type Unit } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnitPanel } from '../developer/UnitPanel';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, problem, startApiServer } from '../test/server';
import { COMPANY_USER } from '../test/user';
import { CommissionObjections } from './CommissionObjections';
import { CompanyLogPage } from './CompanyLogPage';
import { PriceApprovalsPage } from './PriceApprovalsPage';
import { TargetsPage } from './TargetsPage';

let user: CurrentUser = COMPANY_USER;
vi.mock('../session/session', async (original) => ({ ...(await original<object>()), useUser: () => user }));

const server = startApiServer();
beforeEach(() => {
  user = COMPANY_USER;
});

const UNIT = {
  id: 'u-1', projectId: 'p-1', projectName: 'Palm East', code: 'A-101', type: 1, areaSqm: 100, price: 5_000_000, status: 1, visibilityMode: 1, floor: '2', coverImageUrl: null, rowVersion: 'v1',
} as unknown as Unit;

const APPROVAL: PriceApproval = {
  id: 'pa-1', projectId: 'p-1', projectName: 'Palm East', unitId: 'u-1', unitCode: 'A-101', currentPrice: 5_000_000, newPrice: 4_000_000, currencyCode: 'EGP', note: 'Cash buyer', requestedByName: 'Nada Prices',
  createdAtUtc: '2026-12-23T10:00:00Z', status: PriceApprovalStatus.Waiting, decidedByName: null, decidedAtUtc: null, decisionReason: null,
};

describe('price approvals', () => {
  it('offers to ask a manager when the price is below the limit, and sends the price that was typed', async () => {
    const sent: unknown[] = [];
    server.use(
      permissionsHandler(['units.view', 'units.price.edit']),
      http.get(apiPath('/developer/offers'), () => HttpResponse.json([])),
      http.get(apiPath('/developer/units/u-1/history'), () => HttpResponse.json({ prices: [], statuses: [] })),
      http.patch(apiPath('/developer/units/u-1/price'), () => problem(409, 'PRICE_NEEDS_APPROVAL')),
      http.post(apiPath('/developer/units/u-1/price-approvals'), async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(APPROVAL, { status: 201 });
      }),
    );
    renderApp(<UnitPanel unit={UNIT} onOpenAll={() => undefined} />);
    const price = screen.getByRole('spinbutton');
    await waitFor(() => expect(price).toBeEnabled());
    await userEvent.clear(price);
    await userEvent.type(price, '4000000');
    await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
    await userEvent.type(await screen.findByLabelText('Why? (optional)'), 'Cash buyer');
    await userEvent.click(screen.getByRole('button', { name: 'Send to a manager' }));
    expect(await screen.findByText(/You get a notification with the answer/)).toBeInTheDocument();
    expect(sent).toEqual([{ price: 4_000_000, note: 'Cash buyer' }]);
  });

  it('lets only a manager decide, and refuses only with a reason', async () => {
    let item = APPROVAL;
    let rights = ['units.price.edit'];
    server.use(
      http.get(apiPath('/team/my-permissions'), () => HttpResponse.json({ dataScope: 4, isCompanyOwner: false, effectivePermissions: rights })),
      http.get(apiPath('/developer/price-rule'), () => HttpResponse.json({ maxDropPercent: 5 })),
      http.get(apiPath('/developer/price-approvals'), () => HttpResponse.json([item])),
      http.post(apiPath('/developer/price-approvals/pa-1/decision'), async ({ request }) => {
        const body = (await request.json()) as { approve: boolean; reason: string };
        item = { ...APPROVAL, status: PriceApprovalStatus.Refused, decisionReason: body.reason };
        return HttpResponse.json(item);
      }),
    );
    const view = renderApp(<PriceApprovalsPage />);
    expect(await screen.findByText('20% lower')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    view.unmount();

    rights = ['units.price.edit', 'units.price.approve'];
    renderApp(<PriceApprovalsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Refuse' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Too low');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Refuse' }));
    expect(await screen.findByText('Reason: Too low')).toBeInTheDocument();
  });
});

describe('CommissionObjections', () => {
  const OBJECTION: CommissionObjection = { id: 'o-1', openedByName: 'Karim Adel', message: 'We agreed on 3%', createdAtUtc: '2026-12-23T10:00:00Z', reply: null, repliedByName: null, repliedAtUtc: null };

  it('lets a brokerage object once at a time', async () => {
    let items: CommissionObjection[] = [];
    server.use(
      permissionsHandler([]),
      http.get(apiPath('/commissions/records/r-1/objections'), () => HttpResponse.json(items)),
      http.post(apiPath('/commissions/records/r-1/objections'), async ({ request }) => {
        items = [{ ...OBJECTION, message: ((await request.json()) as { text: string }).text }];
        return HttpResponse.json(items[0], { status: 201 });
      }),
    );
    renderApp(<CommissionObjections recordId="r-1" isDeveloper={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Object to this commission' }));
    await userEvent.type(await screen.findByLabelText('What is wrong?'), 'We agreed on 3%');
    await userEvent.click(screen.getByRole('button', { name: 'Send the objection' }));
    expect(await screen.findByText('We agreed on 3%')).toBeInTheDocument();
    expect(screen.getByText('Waiting for the developer')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Object to this commission' })).not.toBeInTheDocument();
  });

  it('gives the answer form only to a developer who may approve commissions', async () => {
    server.use(permissionsHandler(['commissions.approve']), http.get(apiPath('/commissions/records/r-1/objections'), () => HttpResponse.json([OBJECTION])));
    renderApp(<CommissionObjections recordId="r-1" isDeveloper />);
    expect(await screen.findByLabelText('Your answer')).toBeInTheDocument();
  });
});

describe('CompanyLogPage', () => {
  it('names the person and the change in plain words, and filters by area', async () => {
    const asked: (string | null)[] = [];
    server.use(
      http.get(apiPath('/team/company-log'), ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('area'));
        return HttpResponse.json({
          items: [{ id: 1, timestampUtc: '2026-12-23T10:00:00Z', action: 'UNIT_PRICE_CHANGED', entityType: 'Unit', entityId: 'u-1', actorName: 'Nada Prices', before: '{"Price":5000000}', after: '{"Price":4800000,"UnitId":"u-1"}', refused: false }],
          totalCount: 1, page: 1, pageSize: 50,
        });
      }),
    );
    renderApp(<CompanyLogPage />);
    expect(await screen.findByText('Nada Prices')).toBeInTheDocument();
    expect(screen.getByText(/^Price: .*4,800,000/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Units & prices' }));
    await waitFor(() => expect(asked).toEqual([null, 'units']));
  });
});

describe('TargetsPage', () => {
  it('shows the progress and saves a target for a chosen employee', async () => {
    user = { ...COMPANY_USER, companyType: CompanyType.Brokerage };
    const target: SalesTarget = { id: 't-1', month: '2026-12-01', subject: 1, subjectId: 'x-1', subjectName: 'Salma Seller', deals: 4, salesValue: 0, dealsDone: 1, salesDone: 0 };
    const saved: unknown[] = [];
    server.use(
      permissionsHandler(['team.edit']),
      http.get(apiPath('/crm/targets'), () => HttpResponse.json([target])),
      http.get(apiPath('/team/members'), () => HttpResponse.json([{ userId: 'x-2', fullName: 'Omar Agent', status: MembershipStatus.Active }, { userId: 'x-3', fullName: 'Left Person', status: MembershipStatus.Deactivated }])),
      http.put(apiPath('/crm/targets'), async ({ request }) => {
        saved.push(await request.json());
        return HttpResponse.json([target]);
      }),
    );
    renderApp(<TargetsPage />);
    expect(await screen.findByText('1 of 4 deals')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Set a target' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Omar Agent' });
    expect(within(dialog).queryByRole('option', { name: 'Left Person' })).not.toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Number of deals'), '5');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toEqual([expect.objectContaining({ subject: 1, subjectId: 'x-2', deals: 5, salesValue: 0 })]));
  });
});
