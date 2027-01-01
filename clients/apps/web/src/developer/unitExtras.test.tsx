import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IMPORT_FIELDS, ImportRowKind, ImportStatus, NO_EXTRAS, type MarketplaceUnitDetail, type PriceSheetImport } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { MarketplaceUnitPage } from '../marketplace/MarketplaceUnitPage';
import { renderApp } from '../test/renderApp';
import { apiPath, permissionsHandler, startApiServer } from '../test/server';
import { ImportReviewSection } from './ImportReviewSection';
import { templateRows } from './sheetTemplate';
import { UnitForm } from './UnitForm';

const server = startApiServer();
const DETAIL = {
  summary: {
    id: 'u-1', developerId: 'd-1', developerName: 'Palm Homes', projectId: 'p-1', projectName: 'Palm East', projectType: 1, city: 'Cairo', district: 'New Cairo', code: 'A-101', unitType: 1, areaSqm: 130,
    bedrooms: 2, bathrooms: 1, floor: '4', view: null, finishing: null, price: 6_000_000, currencyCode: 'EGP', downPayment: null, status: 1, visibilityMode: 1, earlyAccessEndsAtUtc: null, coverImageUrl: null,
    updatedAtUtc: '2026-12-30T10:00:00Z', commission: null,
  },
  description: null, projectDeliveryDate: null, projectDownPaymentPercent: 10, projectInstallmentYears: 8, assets: [], offers: [], extras: { ...NO_EXTRAS, building: 'B3', facesStreet: true },
} as unknown as MarketplaceUnitDetail;

describe('the place and the payment terms of a unit', () => {
  it('are sent by the unit form', async () => {
    const onSubmit = vi.fn();
    renderApp(<UnitForm busy={false} onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText('Unit code'), 'A-1');
    await userEvent.type(screen.getByLabelText('Price (EGP)'), '6000000');
    await userEvent.type(screen.getByLabelText('Area (m²)'), '130');
    await userEvent.type(screen.getByLabelText('Building'), 'B3');
    await userEvent.selectOptions(screen.getByLabelText('Installments are paid'), 'Quarterly');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit.mock.calls[0]?.[0].extras).toEqual({ ...NO_EXTRAS, building: 'B3', paymentFrequency: 2 });
  });

  it('are shown to a broker on the page of the unit', async () => {
    server.use(
      permissionsHandler(['marketplace.view']),
      http.get(apiPath('/marketplace/units/u-1'), () => HttpResponse.json(DETAIL)),
      http.get(apiPath('/marketplace/saved'), () => HttpResponse.json([])),
    );
    renderApp(<MarketplaceUnitPage />, { path: '/portal/marketplace/units/:unitId', at: '/portal/marketplace/units/u-1' });
    expect(await screen.findByText('Building')).toBeInTheDocument();
    // In one piece: rolling digits would show A1 as 1A in Arabic.
    expect(screen.getByText('B3').tagName).toBe('BDI');
    expect(screen.getByText('On a street')).toBeInTheDocument();
  });

  it('are shown in words in the preview of a sheet', () => {
    const preview = {
      id: 'i-1', projectId: 'p-1', fileName: 'a.xlsx', status: ImportStatus.PreviewReady, headers: ['a'], mapping: { code: 'a', price: 'a' }, newCount: 1, changedCount: 0, unchangedCount: 0, errorCount: 0, missingFromFileCount: 0,
      rows: [{ rowNumber: 2, kind: ImportRowKind.New, code: 'A-1', reopensUnit: false, errorCode: null, changes: [{ field: 'facesStreet', old: null, new: 'true' }, { field: 'paymentFrequency', old: null, new: '2' }] }],
    } as PriceSheetImport;
    renderApp(<ImportReviewSection preview={preview} onChange={vi.fn()} />);
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('Quarterly')).toBeInTheDocument();
  });

  it.each(['ar', 'en'] as const)('have a column in the %s sheet template, and a name in the mapping form', (locale) => {
    const [titles, sample] = templateRows(locale);
    expect(titles).toHaveLength(IMPORT_FIELDS.length);
    expect(sample).toHaveLength(IMPORT_FIELDS.length);
    for (const field of IMPORT_FIELDS) expect(catalogCopy[locale].import.fields[field]).toBeTruthy();
  });
});
