import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_EXTRAS, type MarketplaceUnitDetail, type ProjectDrawings } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDrawingsCard } from '../developer/ProjectDrawingsCard';
import { uploadDrawings } from '../developer/photoFiles';
import { MarketplaceUnitPage } from '../marketplace/MarketplaceUnitPage';
import { sampleDrawing, sampleMasterPlan } from '../sample/drawings';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, startApiServer } from '../test/server';
import { FloorCamera } from './camera';
import { UnitDrawingCard } from './UnitDrawingCard';

vi.mock('../developer/photoFiles', async (load) => ({ ...(await load<object>()), uploadDrawings: vi.fn() }));

const server = startApiServer();
const drawing = sampleDrawing({ bedrooms: 3 });
const DETAIL = {
  summary: {
    id: 'u-1', developerId: 'd-1', developerName: 'Palm Homes', projectId: 'p-1', projectName: 'Palm East', projectType: 1, city: 'Cairo', district: 'New Cairo', code: 'A-101', unitType: 1, areaSqm: 130,
    bedrooms: 3, bathrooms: 2, floor: '4', view: null, finishing: null, price: 6_000_000, currencyCode: 'EGP', downPayment: null, status: 1, visibilityMode: 1, earlyAccessEndsAtUtc: null, coverImageUrl: null,
    updatedAtUtc: '2026-12-30T10:00:00Z', commission: null,
  },
  description: null, projectDeliveryDate: null, projectDownPaymentPercent: 10, projectInstallmentYears: 8, assets: [], offers: [], extras: { ...NO_EXTRAS, building: 'A' },
} as unknown as MarketplaceUnitDetail;

describe('the drawing on the page of a unit', () => {
  const open = (more: Partial<MarketplaceUnitDetail>) => {
    server.use(permissionsHandler(['marketplace.view']), http.get(apiPath('/marketplace/units/u-1'), () => HttpResponse.json({ ...DETAIL, ...more })), http.get(apiPath('/marketplace/saved'), () => HttpResponse.json([])));
    renderApp(<MarketplaceUnitPage />, { path: '/portal/marketplace/units/:unitId', at: '/portal/marketplace/units/u-1' });
  };

  it('shows the size of the room that is chosen, and the whole plan again', async () => {
    open({ drawing });
    const rooms = await screen.findByRole('group', { name: 'Rooms' });
    expect(within(rooms).getAllByRole('button')).toHaveLength(11);
    await userEvent.click(within(rooms).getByRole('button', { name: 'Bedroom 2' }));
    expect(screen.getByRole('heading', { name: 'Bedroom 2' })).toBeInTheDocument();
    expect(screen.getByText('14.4')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Whole drawing' }));
    expect(screen.getByRole('heading', { name: 'Press any room' })).toBeInTheDocument();
  });

  it('keeps the original one press away', async () => {
    open({ drawing });
    await userEvent.click(await screen.findByRole('button', { name: 'Original' }));
    expect(screen.getByRole('img', { name: 'Original drawing from the developer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tour the unit' })).not.toBeInTheDocument();
  });

  it('shows only the original when the drawing was not read well', async () => {
    open({ drawing: drawing && { ...drawing, plan: null } });
    expect(await screen.findByRole('img', { name: 'Original drawing from the developer' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Interactive' })).not.toBeInTheDocument();
  });

  it('offers no original when the page also shows other units', async () => {
    open({ drawing: drawing && { ...drawing, url: null } });
    expect(await screen.findByRole('group', { name: 'Rooms' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Original' })).not.toBeInTheDocument();
  });

  it.each([null, { rooms: [], doors: [], windows: [] }])('shows nothing without an original and without a plan', async (plan) => {
    open({ drawing: drawing && { ...drawing, url: null, plan }, masterPlan: sampleMasterPlan({ extras: { ...NO_EXTRAS, building: 'A' } }) });
    expect(await screen.findByText('Building A is here')).toBeInTheDocument();
    expect(screen.queryByText('Drawing of the unit')).not.toBeInTheDocument();
  });

  it('keeps the room and the camera when only the address of the page is new', async () => {
    const destroy = vi.spyOn(FloorCamera.prototype, 'destroy');
    const Refetched = () => {
      const [url, setUrl] = useState('https://files.example.com/page.jpg?signed=1');
      return <><button type="button" onClick={() => setUrl('https://files.example.com/page.jpg?signed=2')}>Refetch</button>{drawing && <UnitDrawingCard drawing={{ ...drawing, url }} />}</>;
    };
    renderApp(<Refetched />);
    await userEvent.click(within(await screen.findByRole('group', { name: 'Rooms' })).getByRole('button', { name: 'Bedroom 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Refetch' }));
    expect(screen.getByRole('heading', { name: 'Bedroom 2' })).toBeInTheDocument();
    // A new camera is made only after the old one is destroyed.
    expect(destroy).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Original' }));
    expect(screen.getByRole('img', { name: 'Original drawing from the developer' })).toHaveAttribute('src', expect.stringContaining('signed=2'));
  });

  it('marks the building on the master plan, and shows nothing for a unit without drawings', async () => {
    open({ masterPlan: sampleMasterPlan({ extras: { ...NO_EXTRAS, building: 'A' } }) });
    expect(await screen.findByText('Building A is here')).toBeInTheDocument();
    expect(screen.queryByText('Drawing of the unit')).not.toBeInTheDocument();
  });
});

describe('the PDF of a project', () => {
  const page = (number: number, status: number) => ({ id: `g-${number}`, number, status, url: '', kinds: [], error: null });
  const data: ProjectDrawings = {
    canRead: true, units: 30, unitsWithPlan: 24, jobs: [{ jobId: 'j-1', fileName: 'palm.pdf', createdAtUtc: '2026-12-31T10:00:00Z', pages: [page(1, 4), page(2, 5)] }],
    models: [{ code: 'A1', bedrooms: 3, areaSqm: 120, units: 24, drawing }, { code: 'B1', bedrooms: 2, areaSqm: 90, units: 6, drawing: null }],
  };
  const open = (answer: Partial<ProjectDrawings> = {}, permissions = ['projects.view', 'projects.edit']) => {
    server.use(permissionsHandler(permissions), http.get(apiPath('/developer/projects/p-1/drawings'), () => HttpResponse.json({ ...data, ...answer })));
    renderApp(<ProjectDrawingsCard projectId="p-1" />);
  };
  beforeEach(() => void vi.mocked(uploadDrawings).mockReset());

  it('says how many units have a drawing, and asks again for pages that failed', async () => {
    const asked = vi.fn();
    open();
    server.use(http.post(apiPath('/developer/drawings/j-1/retry'), () => { asked(); return new HttpResponse(null, { status: 204 }); }));
    expect(await screen.findByText('24 of 30 units have a drawing')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 pages read')).toBeInTheDocument();
    expect(screen.getByText('No drawing yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Read them again' }));
    await waitFor(() => expect(asked).toHaveBeenCalledOnce());
  });

  it('opens the drawing of a model', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Show the drawing of A1' }));
    expect(await screen.findByRole('group', { name: 'Rooms' })).toBeInTheDocument();
  });

  it('sends the PDF, and says when it was too long', async () => {
    vi.mocked(uploadDrawings).mockResolvedValue({ isCutShort: true });
    open({ jobs: [] });
    const file = new File(['%PDF'], 'palm.pdf', { type: 'application/pdf' });
    await userEvent.upload(await screen.findByLabelText(/PDF file/), file);
    expect(await screen.findByText(/The PDF is uploaded.*first 60 pages/)).toBeInTheDocument();
    expect(vi.mocked(uploadDrawings).mock.calls[0]?.slice(0, 2)).toEqual(['p-1', file]);
  });

  it('says plainly what is wrong with a file', async () => {
    vi.mocked(uploadDrawings).mockRejectedValue(new Error('PasswordException'));
    open({ jobs: [] });
    const input = await screen.findByLabelText(/PDF file/);
    await userEvent.upload(input, new File(['x'], 'palm.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText(/cannot be opened/)).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText(/PDF file/), new File(['x'], 'palm.png', { type: 'image/png' }), { applyAccept: false });
    expect(await screen.findByText('Choose a PDF file.')).toBeInTheDocument();
    expect(uploadDrawings).toHaveBeenCalledOnce();
  });

  it('says that nothing is read before the service is connected, and offers no change to a viewer', async () => {
    open({ canRead: false, unitsWithPlan: 0 }, ['projects.view']);
    expect(await screen.findByText(/Reading them starts when/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/PDF file/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });
});
