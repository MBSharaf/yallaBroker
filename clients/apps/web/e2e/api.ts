import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectSoundLayout, setLocale } from './checks';
import { VIEWPORTS } from './viewports';

/** Shared by the tests that run against the real API and its database. */
export const API = 'http://localhost:5080';
export const PASSWORD = 'Str0ng!Passw0rd';
const env = readFileSync(join(import.meta.dirname, '../../../../.env'), { encoding: 'utf8', flag: 'a+' });
const setting = (name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(env)?.[1]?.trim() ?? '';

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

export const signInAdmin = (page: Page) =>
  signIn(page, setting('PLATFORM_ADMIN_EMAIL'), setting('PLATFORM_ADMIN_PASSWORD'));

export async function checkPages(page: Page, paths: string[], locale: string, outputPath: (name: string) => string) {
  await setLocale(page, locale);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    await page.setViewportSize(viewport);
    for (const path of paths) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expectSoundLayout(page);
      if (name === 'desktop' || name === 'mobile') {
        const file = `${path.slice(1).replaceAll('/', '-')}-${locale}-${name}.png`;
        await page.screenshot({ path: outputPath(file), fullPage: true });
      }
    }
  }
}


const V1 = `${API}/api/v1`;
const PHONE = { 'X-Client-Platform': 'ios', 'X-Device-Id': 'e2e' };

async function bearer(request: APIRequestContext, email: string, password: string) {
  const response = await request.post(`${V1}/auth/login`, { headers: PHONE, data: { email, password } });
  const { accessToken } = (await response.json()) as { accessToken: string };
  return { ...PHONE, Authorization: `Bearer ${accessToken}` };
}

/** An approved company made through the API, so that a test starts at what it is about. */
export async function approvedCompany(request: APIRequestContext, companyType: 1 | 2, name: string, ownerEmail: string) {
  const registered = await request.post(`${V1}/onboarding/companies/register`, {
    data: {
      companyName: name, legalName: name, companyType, countryCode: 'EG', commercialRegisterNo: `CR-${ownerEmail}`, taxCardNo: '1',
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
  const codes = ['COMMERCIAL_REGISTER', 'TAX_CARD', 'AUTHORIZED_SIGNATORY_ID', ...(companyType === 2 ? ['GOEIC_REGISTRY_CERT'] : [])];
  for (const documentCode of codes) {
    const presigned = await request.post(`${documents}/presign`, { headers: owner, data: { documentCode, ...file } });
    const { uploadUrl, storageKey } = (await presigned.json()) as { uploadUrl: string; storageKey: string };
    await request.put(new URL(uploadUrl, API).href, { headers: { 'Content-Type': 'application/pdf' }, data: content });
    const attached = await request.post(documents, {
      headers: owner,
      data: { documentCode, storageKey, originalFileName: file.fileName, contentType: file.contentType, fileSizeBytes: file.fileSizeBytes },
    });
    expect(attached.status()).toBe(201);
  }
  const admin = await bearer(request, setting('PLATFORM_ADMIN_EMAIL'), setting('PLATFORM_ADMIN_PASSWORD'));
  const approved = await request.post(`${V1}/admin/companies/${companyId}/approve`, { headers: admin });
  expect(approved.status()).toBe(204);
  return companyId;
}
