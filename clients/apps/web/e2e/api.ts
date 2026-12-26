import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { ADMIN_EMAIL, adminPassword, TEST_API } from '../../../e2e/test-api';
import { expectSoundLayout, setLocale } from './checks';
import { VIEWPORTS } from './viewports';

/** Shared by the tests that run against the real API and its database. */
export const API = TEST_API;
export const PASSWORD = 'Str0ng!Passw0rd';

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

/** Opens a page from the side menu. On a phone the same menu slides in and lists every page of a section. */
export async function openSection(page: Page, section: string, name = section) {
  await expect(page).not.toHaveURL(/sign-in/);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  const open = page.getByRole('button', { name: 'Menu', exact: true });
  if (await open.isVisible()) {
    await open.click();
    await page.getByRole('dialog', { name: 'Main navigation' }).getByRole('link', { name, exact: true }).click();
    return;
  }
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: section }).click();
  if (name !== section) await page.getByRole('navigation', { name: 'Pages of this section' }).getByRole('link', { name, exact: true }).click();
}

/** An approved company lands on its dashboard. */
export async function expectCompanyHome(page: Page) {
  await expect(page).toHaveURL(/\/portal\/(overview|brokerage)$/);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
}

export const signInAdmin = (page: Page) => signIn(page, ADMIN_EMAIL, adminPassword());

export async function checkPages(page: Page, paths: string[], locale: string, outputPath: (name: string) => string) {
  await setLocale(page, locale);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of paths) {
    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
      await page.setViewportSize(viewport);
      // The sizes between are reached by resizing the window. Desktop and mobile start the page anew.
      if (name === 'desktop' || name === 'mobile') await page.goto(path);
      await page.waitForLoadState('networkidle');
      // Without this, a redirect to the sign-in page would be checked instead and pass.
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      // On a busy computer the network falls quiet for a moment before the page has its data.
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 15_000 });
      await expectSoundLayout(page);
      if (name === 'desktop' || name === 'mobile') {
        const file = `${path.slice(1).replaceAll('/', '-')}-${locale}-${name}.png`;
        await page.screenshot({ path: outputPath(file), fullPage: true });
      }
    }
  }
}


export const V1 = `${API}/api/v1`;
export const PHONE = { 'X-Client-Platform': 'ios', 'X-Device-Id': 'e2e' };

/** Headers of a signed-in caller, for setting data up through the API. */
export async function bearer(request: APIRequestContext, email: string, password: string) {
  const response = await request.post(`${V1}/auth/login`, { headers: PHONE, data: { email, password } });
  const { accessToken } = (await response.json()) as { accessToken: string };
  return { ...PHONE, Authorization: `Bearer ${accessToken}` };
}

/** Gives a company a paid plan, as the platform team does. */
export async function grantPlan(request: APIRequestContext, companyId: string, planCode: string) {
  const admin = await bearer(request, ADMIN_EMAIL, adminPassword());
  const granted = await request.post(`${V1}/admin/billing/companies/${companyId}/plan`, { headers: admin, data: { planCode, months: 1, reason: 'Browser test' } });
  expect(granted.status()).toBe(200);
}

/** An approved company made through the API, so that a test starts at what it is about. Without a plan code it has not paid. */
export async function approvedCompany(request: APIRequestContext, companyType: 1 | 2, name: string, ownerEmail: string, countryCode = 'EG', planCode?: string) {
  const registered = await request.post(`${V1}/onboarding/companies/register`, {
    data: {
      companyName: name, legalName: name, companyType, countryCode, commercialRegisterNo: `CR-${ownerEmail}`, taxCardNo: '1',
      goeicRegistryNo: 'G-1', officialEmail: ownerEmail, phoneNumber: '+201000000000', address: 'Cairo',
      contactPersonName: 'Owner', ownerFullName: 'Owner', ownerEmail, ownerPassword: PASSWORD,
    },
  });
  expect(registered.status()).toBe(201);
  const { companyId } = (await registered.json()) as { companyId: string };
  const owner = await bearer(request, ownerEmail, PASSWORD);
  const documents = `${V1}/onboarding/companies/${companyId}/documents`;
  const content = Buffer.from('%PDF-1.7 test');
  const file = { contentType: 'application/pdf', fileName: 'a.pdf', fileSizeBytes: content.length };
  // The server decides which papers a country needs. Only Egypt has a list today.
  const needed = await request.get(`${V1}/onboarding/document-requirements?country=${countryCode}&companyType=${companyType}`);
  for (const { documentCode } of (await needed.json()) as { documentCode: string }[]) {
    const presigned = await request.post(`${documents}/presign`, { headers: owner, data: { documentCode, ...file } });
    const { uploadUrl, storageKey } = (await presigned.json()) as { uploadUrl: string; storageKey: string };
    await request.put(new URL(uploadUrl, API).href, { headers: { 'Content-Type': 'application/pdf' }, data: content });
    const attached = await request.post(documents, {
      headers: owner,
      data: { documentCode, storageKey, originalFileName: file.fileName, contentType: file.contentType, fileSizeBytes: file.fileSizeBytes },
    });
    expect(attached.status()).toBe(201);
  }
  const admin = await bearer(request, ADMIN_EMAIL, adminPassword());
  const approved = await request.post(`${V1}/admin/companies/${companyId}/approve`, { headers: admin });
  expect(approved.status()).toBe(204);
  if (planCode) await grantPlan(request, companyId, planCode);
  return companyId;
}
