import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, startApiServer } from '../test/server';
import { PlanGate } from './PlanGate';

const server = startApiServer();
const answer = (lockedFeatures: string[], effectivePermissions: string[] = []) =>
  server.use(http.get(apiPath('/team/my-permissions'), () => HttpResponse.json({ dataScope: 3, isCompanyOwner: false, effectivePermissions, lockedFeatures })));
const page = <PlanGate feature="reports"><p>The report</p></PlanGate>;

it('shows a page that the plan includes', async () => {
  answer(['commissions']);
  renderApp(page);
  expect(await screen.findByText('The report')).toBeInTheDocument();
});

it('shows how to upgrade instead of a page that the plan does not include', async () => {
  answer(['reports'], ['billing.manage']);
  renderApp(page);
  expect(await screen.findByRole('link', { name: /See the plans|شوف الباقات/ })).toHaveAttribute('href', '/portal/billing');
  expect(screen.queryByText('The report')).toBeNull();
});

it('sends an employee who may not pay to the account owner', async () => {
  answer(['reports']);
  renderApp(page);
  expect(await screen.findByText(/Ask the account owner|اطلب من صاحب الحساب/)).toBeInTheDocument();
  expect(screen.queryByRole('link')).toBeNull();
});
