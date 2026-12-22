import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { File as SendableFile } from 'node:buffer';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, problem, startApiServer } from '../test/server';
import { OnboardingPage } from './OnboardingPage';

const server = startApiServer();
const REGISTER = '/onboarding/companies/register';
const REQUIREMENT = {
  id: 'r-1', countryCode: 'EG', companyType: 1, documentCode: 'COMMERCIAL_REGISTER', displayNameAr: 'السجل التجاري',
  displayNameEn: 'Commercial Register', descriptionAr: '', descriptionEn: '', isRequired: true, isActive: true, displayOrder: 1,
  allowedMimeTypes: 'application/pdf', maxFileSizeBytes: 1_048_576,
};
const ACCOUNT = {
  'Your Full Name': 'Salma Adel', 'Your Work Email': 'salma@example.com', Password: 'Str0ng!Passw0rd',
  'Company Official Email': 'info@example.com', 'Company Address': 'Sheikh Zayed',
};
const COMPANY = {
  'Company Legal Name': 'Palm Homes', 'Commercial Register No.': 'CR-1', 'Tax Card Number': 'TC-1', 'Official WhatsApp / Phone': '+20 100 554 2191',
};

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  server.use(http.get(apiPath('/onboarding/document-requirements'), () => HttpResponse.json([REQUIREMENT])));
});

function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function reachCompanyStep() {
  renderApp(<OnboardingPage />);
  fill(ACCOUNT);
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Verify Your Company' });
  fill(COMPANY);
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Submit for Verification' }));
// Node's File: fetch() cannot send the one of jsdom.
const PDF = new SendableFile(['%PDF-1.7'], 'cr.pdf', { type: 'application/pdf' }) as unknown as File;
const choosePdf = async () => userEvent.upload(await screen.findByLabelText(/Commercial Register(?! No)/), PDF);

it('stays on the first step until its fields are right', async () => {
  renderApp(<OnboardingPage />);
  fill({ ...ACCOUNT, Password: 'weak' });
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

  expect(await screen.findByText('Use at least 10 characters with upper and lower case, a number and a symbol.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Create Your Account' })).toBeInTheDocument();
});

it('does not register a company without its required document', async () => {
  await reachCompanyStep();
  await submit();
  expect(await screen.findByText('This document is required.')).toBeInTheDocument();
});

it('returns to the email field when the email already has an account', async () => {
  server.use(http.post(apiPath(REGISTER), () => problem(409, 'DUPLICATE_EMAIL')));
  await reachCompanyStep();
  await choosePdf();
  await submit();

  expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument();
  expect(screen.getByLabelText('Your Work Email')).toHaveValue('salma@example.com');
});

it('registers once and sends a failed document again', async () => {
  const registered: unknown[] = [];
  let storageIsUp = false;
  server.use(
    http.post(apiPath(REGISTER), async ({ request }) => {
      registered.push(await request.json());
      return HttpResponse.json({ companyId: 'c-9' }, { status: 201 });
    }),
    http.post(apiPath('/auth/login'), () => HttpResponse.json({ requiresMfa: false, user: null })),
    http.post(apiPath('/onboarding/companies/c-9/documents/presign'), () =>
      HttpResponse.json({ storageKey: 'k-1', uploadUrl: '/storage/k-1', httpMethod: 'PUT', requiredHeaders: {} }),
    ),
    http.put('http://localhost/storage/k-1', () => new HttpResponse(null, { status: storageIsUp ? 200 : 503 })),
    http.post(apiPath('/onboarding/companies/c-9/documents'), () => new HttpResponse(null, { status: 201 })),
  );
  await reachCompanyStep();
  await choosePdf();
  await submit();

  expect(await screen.findByRole('heading', { name: 'Some Documents Were Not Sent' })).toBeInTheDocument();
  storageIsUp = true;
  await userEvent.click(screen.getByRole('button', { name: 'Send again' }));
  expect(await screen.findByRole('heading', { name: 'Application Received' })).toBeInTheDocument();
  expect(registered).toHaveLength(1);
  expect(registered[0]).toMatchObject({ companyType: 1, legalName: 'Palm Homes', ownerEmail: 'salma@example.com', commercialRegisterNo: 'CR-1' });
});
