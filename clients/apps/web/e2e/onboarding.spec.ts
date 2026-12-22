import type { Page } from '@playwright/test';
import { expect, test } from '../../../e2e/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

const COMPANY_ID = '0194f0a0-0000-7000-8000-000000000001';
const STORAGE = 'http://storage.test';

const requirement = (documentCode: string, displayNameEn: string, displayNameAr: string) => ({
  documentCode,
  displayNameEn,
  displayNameAr,
  isRequired: true,
  allowedMimeTypes: 'application/pdf,image/jpeg,image/png',
  maxFileSizeBytes: 10_485_760,
});

// Mirrors the requirements seeded in the API's IdentityDbContext.
const BASE = [
  requirement('COMMERCIAL_REGISTER', 'Commercial Register', 'السجل التجاري'),
  requirement('TAX_CARD', 'Tax Card', 'البطاقة الضريبية'),
  requirement('AUTHORIZED_SIGNATORY_ID', 'Authorized Signatory ID', 'هوية المفوض بالتوقيع'),
];
const GOEIC = requirement('GOEIC_REGISTRY_CERT', 'GOEIC Certificate', 'شهادة القيد GOEIC');

interface Call {
  path: string;
  body: Record<string, unknown>;
  csrf: string | undefined;
}

/** Stands in for the API and object storage. `failStorage` is how many uploads to reject first. */
async function mockApi(page: Page, options: { conflict?: string; failStorage?: number } = {}) {
  const calls: Call[] = [];
  const storageHeaders: string[] = [];
  let failures = options.failStorage ?? 0;

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    if (path === '/onboarding/document-requirements') {
      return route.fulfill({ json: url.searchParams.get('companyType') === '2' ? [...BASE, GOEIC] : BASE });
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    calls.push({ path, body, csrf: request.headers()['x-csrf-token'] });
    if (path === '/onboarding/companies/register') {
      return options.conflict
        ? route.fulfill({ status: 409, json: { errorCode: options.conflict } })
        : route.fulfill({ status: 201, json: { companyId: COMPANY_ID } });
    }
    if (path === '/auth/me') return route.fulfill({ status: 401, json: { errorCode: 'UNAUTHENTICATED' } });
    if (path === '/auth/login') {
      return route.fulfill({ json: {}, headers: { 'Set-Cookie': 'XSRF-TOKEN=csrf-123; Path=/' } });
    }
    if (path.endsWith('/presign')) {
      return route.fulfill({
        json: {
          storageKey: `key/${String(body.documentCode)}`,
          uploadUrl: `${STORAGE}/${String(body.documentCode)}`,
          httpMethod: 'PUT',
          requiredHeaders: { 'Content-Type': body.contentType },
        },
      });
    }
    return route.fulfill({ status: 201, json: {} });
  });

  await page.route(`${STORAGE}/**`, (route) => {
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    storageHeaders.push(route.request().headers()['content-type'] ?? '');
    return route.fulfill({ status: failures-- > 0 ? 403 : 200, headers });
  });
  return { calls, storageHeaders };
}

async function fillAccount(page: Page) {
  await page.getByLabel('Your Full Name').fill('Khaled Samir');
  await page.getByLabel('Your Work Email').fill('khaled@example.com');
  await page.getByLabel('Password').fill('Str0ng!Passw0rd');
  await page.getByLabel('Company Official Email').fill('info@example.com');
  await page.getByLabel('Company Address').fill('12 Street, New Cairo');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Verify Your Company' })).toBeFocused();
}

async function fillCompany(page: Page, documents: string[]) {
  await page.getByLabel('Company Legal Name').fill('Palm Crest Developments');
  await page.getByLabel('Commercial Register No.').fill('CR-104892');
  await page.getByLabel('Tax Card Number').fill('482-910-334');
  await page.getByLabel('Official WhatsApp / Phone').fill('+20 100 554 2190');
  for (const name of documents) {
    await page
      .locator('label', { hasText: name })
      .locator('input[type=file]')
      .setInputFiles({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  }
}

const DOCUMENTS = ['Commercial Register', 'Tax Card', 'Authorized Signatory ID'];
const submit = (page: Page) => page.getByRole('button', { name: 'Submit for Verification' }).click();

test('a developer registers once and every document is sent', async ({ page }) => {
  const { calls } = await mockApi(page);
  await page.goto('/apply?role=developer');
  await fillAccount(page);
  await fillCompany(page, DOCUMENTS);
  await submit(page);

  await expect(page.getByRole('heading', { name: 'Application Received' })).toBeVisible();
  const register = calls.filter((call) => call.path.endsWith('/register'));
  expect(register).toHaveLength(1);
  expect(register[0]?.body).toEqual({
    companyType: 1,
    countryCode: 'EG',
    companyName: 'Palm Crest Developments',
    legalName: 'Palm Crest Developments',
    commercialRegisterNo: 'CR-104892',
    taxCardNo: '482-910-334',
    goeicRegistryNo: null,
    officialEmail: 'info@example.com',
    phoneNumber: '+20 100 554 2190',
    address: '12 Street, New Cairo',
    contactPersonName: 'Khaled Samir',
    ownerFullName: 'Khaled Samir',
    ownerEmail: 'khaled@example.com',
    ownerPassword: 'Str0ng!Passw0rd',
  });
  const attached = calls.filter((call) => call.path.endsWith('/documents'));
  expect(attached.map((call) => call.body.documentCode).sort()).toEqual(
    BASE.map((item) => item.documentCode).sort(),
  );
  expect(attached.every((call) => call.csrf === 'csrf-123')).toBe(true);
});

test('empty steps show errors and go nowhere', async ({ page }) => {
  const { calls } = await mockApi(page);
  await page.goto('/apply');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('This field is required.')).toHaveCount(5);
  await expect(page.getByLabel('Your Full Name')).toBeFocused();

  await fillAccount(page);
  await submit(page);
  await expect(page.getByText('This field is required.')).toHaveCount(4);
  await expect(page.getByText('This document is required.')).toHaveCount(3);
  expect(calls).toEqual([]);
});

test('brokerages must give GOEIC details, developers may', async ({ page }) => {
  const { calls } = await mockApi(page);
  await page.goto('/apply?role=brokerage');
  await fillAccount(page);
  const toggle = page.getByRole('switch', { name: 'GOEIC License' });
  await expect(toggle).toBeChecked();
  await expect(toggle).toBeDisabled();
  await expect(page.getByText('GOEIC Certificate')).toBeVisible();

  await page.getByRole('radio', { name: 'Real Estate Developer' }).click();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await page.getByLabel('GOEIC Registry No.').fill('G-77');
  await fillCompany(page, DOCUMENTS);
  await submit(page);
  await expect(page.getByRole('heading', { name: 'Application Received' })).toBeVisible();
  expect(calls[0]?.body).toMatchObject({ companyType: 1, goeicRegistryNo: 'G-77' });
});

test('a taken email returns to the account step with the answers kept', async ({ page, allowConsoleErrors }) => {
  allowConsoleErrors(/409 .*companies\/register/);
  await mockApi(page, { conflict: 'DUPLICATE_EMAIL' });
  await page.goto('/apply');
  await fillAccount(page);
  await fillCompany(page, DOCUMENTS);
  await submit(page);
  await expect(page.getByText('An account with this email already exists.')).toBeVisible();
  await expect(page.getByLabel('Your Full Name')).toHaveValue('Khaled Samir');
});

test('failed uploads are resent without registering again', async ({ page, allowConsoleErrors }) => {
  allowConsoleErrors(/403 .*storage\.test/);
  const { calls } = await mockApi(page, { failStorage: 2 });
  await page.goto('/apply');
  await fillAccount(page);
  await fillCompany(page, DOCUMENTS);
  await submit(page);

  await expect(page.getByRole('heading', { name: 'Some Documents Were Not Sent' })).toBeVisible();
  await expect(page.getByText('Not sent', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Send again' }).click();
  await expect(page.getByRole('heading', { name: 'Application Received' })).toBeVisible();

  expect(calls.filter((call) => call.path.endsWith('/register'))).toHaveLength(1);
  expect(calls.filter((call) => call.path.endsWith('/login'))).toHaveLength(1);
  expect(calls.filter((call) => call.path.endsWith('/documents'))).toHaveLength(3);
});

test('a file with an Arabic name uploads, and a wrong type is refused', async ({ page }) => {
  const { storageHeaders } = await mockApi(page);
  await page.goto('/apply');
  await fillAccount(page);
  await fillCompany(page, DOCUMENTS);
  const input = page.locator('label', { hasText: 'Tax Card' }).locator('input[type=file]');
  await input.setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF') });
  await expect(page.getByText('This file type is not accepted.')).toBeVisible();
  await input.setInputFiles({ name: 'بطاقة.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await submit(page);
  await expect(page.getByRole('heading', { name: 'Application Received' })).toBeVisible();
  expect(storageHeaders).toEqual(Array(3).fill('application/pdf'));
});

test('losing the connection keeps the form and explains why', async ({ page, allowConsoleErrors }) => {
  allowConsoleErrors(/ERR_FAILED .*companies\/register/);
  await mockApi(page);
  await page.goto('/apply');
  await fillAccount(page);
  await fillCompany(page, DOCUMENTS);
  await page.route('**/companies/register', (route) => route.abort());
  await submit(page);
  await expect(page.getByRole('alert')).toContainText('No connection');
  await expect(page.getByLabel('Company Legal Name')).toHaveValue('Palm Crest Developments');
});

for (const locale of LOCALES) {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`apply ${locale} ${name}: both steps have a sound layout`, async ({ page }, info) => {
      await mockApi(page);
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setLocale(page, locale);
      await page.goto('/apply?role=brokerage');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expectSoundLayout(page);
      await page.screenshot({ path: info.outputPath(`apply1-${locale}-${name}.png`), fullPage: true });

      for (const [field, value] of Object.entries({
        ownerFullName: 'Khaled Samir',
        ownerEmail: 'khaled@example.com',
        ownerPassword: 'Str0ng!Passw0rd',
        officialEmail: 'info@example.com',
        address: 'New Cairo',
      })) {
        await page.locator(`input[name=${field}]`).fill(value);
      }
      await page.locator('button[type=submit]').click();
      await expect(page.locator('input[type=file]')).toHaveCount(4);
      await page.locator('button[type=submit]').click();
      await expect(page.locator('[aria-invalid=true]').first()).toBeVisible();
      await expectSoundLayout(page);
      await page.screenshot({ path: info.outputPath(`apply2-${locale}-${name}.png`), fullPage: true });
    });
  }
}
