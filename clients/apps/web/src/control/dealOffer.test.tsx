import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DealStatus, LeadStatus, type DealSummary, type LeadSummary } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { InstallmentCard } from '../marketplace/InstallmentCard';
import { DealBoard } from '../crm/DealBoard';
import { CommissionNote } from '../marketplace/CommissionNote';
import { renderApp } from '../test/renderApp';
import { apiPath, problem, startApiServer } from '../test/server';
import { AnswerTime } from './ClientTiming';
import { DealOfferDialog } from './DealOfferDialog';

const server = startApiServer();
const UNIT = { id: 'u-1', code: 'A-101', projectId: 'p-1', price: 5_000_000 };
const lead = (id: string, customerFullName: string, status: number) => ({ id, customerFullName, referenceCode: `CIL-${id}`, status, projectId: 'p-1', unitId: 'u-1' }) as LeadSummary;
const pageOf = (items: unknown[]) => HttpResponse.json({ items, totalCount: items.length, page: 1, pageSize: 25 });

describe('DealOfferDialog', () => {
  it('offers a deal for an open client, and shows why the server refused', async () => {
    const sent: unknown[] = [];
    server.use(
      http.get(apiPath('/crm/leads'), () => pageOf([lead('l-1', 'Mona', LeadStatus.Pending), lead('l-2', 'Refused client', LeadStatus.Rejected)])),
      http.post(apiPath('/crm/deals/offers'), async ({ request }) => {
        sent.push(await request.json());
        return sent.length === 1 ? problem(409, 'DEAL_ALREADY_OPEN') : HttpResponse.json({ summary: { id: 'd-1' } as DealSummary }, { status: 201 });
      }),
    );
    const onClose = vi.fn();
    renderApp(<DealOfferDialog unit={UNIT} onClose={onClose} onRegister={vi.fn()} />);
    const client = await screen.findByLabelText('Client');
    expect(await screen.findByRole('option', { name: /Mona/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Refused client/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(client, 'l-1');
    await userEvent.type(screen.getByLabelText('Note for the developer (optional)'), 'Visit on Thursday');
    await userEvent.click(screen.getByRole('button', { name: 'Send the deal' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already has an open deal');
    await userEvent.click(screen.getByRole('button', { name: 'Send the deal' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent[1]).toEqual({ leadId: 'l-1', unitId: 'u-1', dealValue: 5_000_000, note: 'Visit on Thursday' });
  });

  it('sends a broker without clients on the project to register one', async () => {
    server.use(http.get(apiPath('/crm/leads'), () => pageOf([])));
    const onRegister = vi.fn();
    renderApp(<DealOfferDialog unit={UNIT} onClose={vi.fn()} onRegister={onRegister} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Register a client' }));
    expect(onRegister).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Send the deal' })).not.toBeInTheDocument();
  });
});

describe('AnswerTime', () => {
  it('tells the developer when a deal is late', () => {
    const { unmount } = renderApp(<AnswerTime dueAtUtc="2020-01-01T00:00:00Z" isDeveloper />);
    expect(screen.getByText('The time to answer is over')).toBeInTheDocument();
    unmount();
    renderApp(<AnswerTime dueAtUtc={null} isDeveloper />);
    expect(screen.queryByText('The time to answer is over')).not.toBeInTheDocument();
  });
});

describe('the terms of a unit', () => {
  it('shows the commission of the brokerage, and nothing when no rule covers the unit', () => {
    const { unmount } = renderApp(<CommissionNote commission={{ ratePercent: 3, amount: 150_000, bonusAmount: 0 }} />);
    expect(screen.getByText(/Your commission/)).toHaveTextContent('3%');
    expect(screen.getByText(/Your commission/)).toHaveTextContent('150,000');
    unmount();
    renderApp(<CommissionNote commission={null} />);
    expect(screen.queryByText(/Your commission/)).not.toBeInTheDocument();
  });

  it('starts the instalment from the down payment of the unit itself', () => {
    renderApp(<InstallmentCard price={5_000_000} downPayment={750_000} downPercent={10} years={5} />);
    expect(screen.getByLabelText(/Down payment/)).toHaveValue('15');
    expect(screen.getByLabelText(/Years/)).toHaveValue('5');
  });
});

describe('DealBoard', () => {
  it('keeps an offered deal apart until the developer agrees', async () => {
    const deal = { id: 'd-1', unitCode: 'A-101', dealValue: 1, currencyCode: 'EGP', customerFullName: 'Mona', status: DealStatus.NewLead } as DealSummary;
    const onMove = vi.fn();
    renderApp(<DealBoard deals={[deal]} selectedId={null} onSelect={vi.fn()} onMove={onMove} partner={() => 'Nile'} />);
    expect(within(screen.getByRole('region', { name: 'Contact' })).queryByText('A-101')).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('region', { name: 'New' })).getByRole('button', { name: 'Move to Accepted' }));
    expect(onMove).toHaveBeenCalledWith(deal, DealStatus.Accepted);
  });
});
