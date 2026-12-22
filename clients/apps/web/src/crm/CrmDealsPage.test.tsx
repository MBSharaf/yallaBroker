import { crmApi, DealStatus, type DealDetail, type DealSummary } from '@yallabroker/core';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import userEvent from '@testing-library/user-event';
import { CrmDealsPage } from './CrmDealsPage';

vi.mock('../portal/permissions', () => ({ usePermissions: () => ({ can: () => true }) }));
afterEach(() => vi.restoreAllMocks());

it('keeps the next stage closed until the page has the new version of the deal', async () => {
  const before = { id: 'deal-1', dealReference: 'DL-1', customerFullName: 'Karim', dealValue: 9_400_000, currencyCode: 'EGP', createdAtUtc: '2026-12-20T09:00:00Z', lastActivityAtUtc: '2026-12-20T09:00:00Z', status: DealStatus.NewLead, rowVersion: 'v1' } as DealSummary;
  const after = { ...before, status: DealStatus.Reserved, rowVersion: 'v2' };
  let saved = false;
  let finishReload = () => {};
  vi.spyOn(crmApi, 'listDeals').mockImplementation(() =>
    Promise.resolve({ items: [saved ? after : before], page: 1, pageSize: 20, totalCount: 1, hasNextPage: false }));
  vi.spyOn(crmApi, 'getDeal').mockImplementation(async (): Promise<DealDetail> => {
    const summary = saved ? after : before;
    if (saved) await new Promise<void>((resolve) => (finishReload = resolve));
    return { summary, notes: [], history: [], documents: [] };
  });
  const change = vi.spyOn(crmApi, 'transitionDealStatus').mockImplementation(() => {
    saved = true;
    return Promise.resolve(after);
  });
  const chooseStage = async (stage: number) =>
    userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Advance Deal Stage' }), String(stage));

  renderApp(<CrmDealsPage />);
  await chooseStage(DealStatus.Reserved);
  await userEvent.click(screen.getByRole('button', { name: 'Update Stage' }));
  await screen.findByText(/Deal moved to/);
  await chooseStage(DealStatus.Contracted);
  expect(screen.getByRole('button', { name: 'Update Stage' })).toBeDisabled();

  finishReload();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Update Stage' })).toBeEnabled());
  await userEvent.click(screen.getByRole('button', { name: 'Update Stage' }));
  expect(change).toHaveBeenLastCalledWith('deal-1', expect.objectContaining({ rowVersion: 'v2' }));
});
