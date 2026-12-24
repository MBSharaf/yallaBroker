import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CompanyType, ConversationState, ImportRowKind, ImportStatus, type ConversationSummary, type PriceSheetImport, type Project } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { TakeoverDialog } from '../chat/TakeoverDialog';
import { WaitingChatPopup } from '../chat/WaitingChatPopup';
import { UnitTeaserPage } from '../public/UnitTeaserPage';
import { ProjectTeaserPage } from '../public/ProjectTeaserPage';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, problem, startApiServer } from '../test/server';
import { COMPANY_USER } from '../test/user';
import { ImportReviewSection } from './ImportReviewSection';
import { ProjectsPage } from './ProjectsPage';

vi.mock('../session/session', async (original) => ({ ...(await original<object>()), useUser: () => COMPANY_USER }));
const server = startApiServer();
const visitor = http.get(apiPath('/auth/me'), () => problem(401, 'UNAUTHENTICATED'));
const PROJECT = { id: 'p-1', name: 'Palm East', status: 2, visibilityMode: 1, unitCount: 0, availableCount: 0, fromPrice: null, coverImageUrl: null } as Project;
const UNIT = {
  id: 'u-1', projectId: 'p-1', projectName: 'Palm East', developerName: 'Palm Homes', city: 'Cairo', district: 'New Cairo', type: 1, areaSqm: 130, bedrooms: 2, bathrooms: 1, floor: '3', view: 'Pool',
  finishing: null, description: null, price: 6_000_000, currencyCode: 'EGP', downPayment: 600_000, installmentYears: 8, deliveryDate: null, status: 1, photos: ['https://img.example.com/1.jpg', 'https://img.example.com/2.jpg'],
};

describe('uploading an Excel sheet', () => {
  it('starts from the projects page', async () => {
    server.use(permissionsHandler(['projects.view', 'projects.create', 'units.import_ai']), http.get(apiPath('/developer/projects'), () => HttpResponse.json([PROJECT])));
    renderApp(<ProjectsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Upload an Excel sheet' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.selectOptions(within(dialog).getByLabelText('Project'), 'p-1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Went to /portal/projects/p-1/import')).toBeInTheDocument();
  });

  it('shows the commission and the photos of a row, and that the AI read the file', () => {
    const preview = {
      id: 'i-1', projectId: 'p-1', fileName: 'a.xlsx', status: ImportStatus.PreviewReady, headers: ['a'], mapping: { code: 'a', price: 'a' }, newCount: 1, changedCount: 0, unchangedCount: 0, errorCount: 0, missingFromFileCount: 0, readByAi: true,
      rows: [{ rowNumber: 2, kind: ImportRowKind.New, code: 'A-1', reopensUnit: false, errorCode: null, changes: [{ field: 'commission', old: null, new: '3.5' }, { field: 'photos', old: null, new: '2' }] }],
    } as PriceSheetImport;
    renderApp(<ImportReviewSection preview={preview} onChange={vi.fn()} />);
    expect(screen.getByText('The AI read your columns')).toBeInTheDocument();
    expect(screen.getByText('3.5%')).toBeInTheDocument();
    expect(screen.getByText('2 photos')).toBeInTheDocument();
  });
});

describe('a link that was shared on WhatsApp', () => {
  it('shows a visitor the unit, and asks to register before any contact', async () => {
    server.use(visitor, http.get(apiPath('/public/units/u-1'), () => HttpResponse.json(UNIT)));
    renderApp(<UnitTeaserPage />, { path: '/u/:unitId', at: '/u/u-1' });
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Palm East');
    expect(screen.getByText(/6,000,000/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Register your company for free' })).toHaveAttribute('href', '/apply?role=brokerage');
    expect(screen.getByRole('link', { name: 'I have an account' })).toHaveAttribute('href', '/sign-in?next=%2Fportal%2Fmarketplace%2Funits%2Fu-1');
    await userEvent.click(screen.getByRole('button', { name: 'Photo 2' }));
    expect(screen.getByRole('button', { name: 'Photo 2' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('takes an approved brokerage straight to the unit', async () => {
    server.use(http.get(apiPath('/auth/me'), () => HttpResponse.json({ ...COMPANY_USER, companyType: CompanyType.Brokerage })), http.get(apiPath('/public/units/u-1'), () => HttpResponse.json(UNIT)));
    renderApp(<UnitTeaserPage />, { path: '/u/:unitId', at: '/u/u-1' });
    expect(await screen.findByText('Went to /portal/marketplace/units/u-1')).toBeInTheDocument();
  });

  it('lists the open units of a project', async () => {
    const card = { id: 'u-1', type: 1, areaSqm: 130, bedrooms: 2, floor: '3', price: 6_000_000, currencyCode: 'EGP', coverUrl: null };
    server.use(visitor, http.get(apiPath('/public/projects/p-1'), () => HttpResponse.json({ name: 'Palm East', developerName: 'Palm Homes', type: 1, city: 'Cairo', district: 'New Cairo', fromPrice: 6_000_000, photos: [], units: [card] })));
    renderApp(<ProjectTeaserPage />, { path: '/p/:projectId', at: '/p/p-1' });
    expect(await screen.findByRole('link', { name: /Apartment/ })).toHaveAttribute('href', '/u/u-1');
  });
});

describe('an employee and the assistant', () => {
  it('says what happens before the employee joins', async () => {
    const onConfirm = vi.fn();
    renderApp(<TakeoverDialog employeeName="Hana Adel" busy={false} onClose={vi.fn()} onConfirm={onConfirm} />);
    expect(screen.getByRole('dialog')).toHaveTextContent('Hana Adel');
    expect(screen.getByRole('dialog')).toHaveTextContent('Return to the assistant');
    await userEvent.click(screen.getByRole('button', { name: 'Join the chat' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('pops up when the assistant needs an employee, and stays away after "Later"', async () => {
    const waiting = { id: 'c-1', brokerDisplayName: 'Karim', brokerageName: 'Nile', state: ConversationState.WaitingForHuman, escalationReason: 'Asks for a discount' } as ConversationSummary;
    server.use(http.get(apiPath('/chat/conversations'), () => HttpResponse.json({ items: [waiting], totalCount: 1, page: 1, pageSize: 50 })));
    renderApp(<WaitingChatPopup />);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Karim');
    expect(dialog).toHaveTextContent('Asks for a discount');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Later' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
