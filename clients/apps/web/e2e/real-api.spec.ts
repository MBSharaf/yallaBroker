import type { Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';
import { emailFolder } from '../../../e2e/test-api';
import { expect, test } from '../../../e2e/test';
import { checkPages, expectCompanyHome, grantPlan, PASSWORD, openSection, signIn, signInAdmin } from './api';
import { LOCALES } from './viewports';

/** Phases 6 and 7 against the real API and database that `e2e/test-api.ts` starts. */
test.describe.configure({ mode: 'serial', timeout: 150_000 });

const tag = Date.now().toString(36);
const owner = `owner.${tag}@example.com`;
const employee = `karim.${tag}@example.com`;
const company = `Nile Edge ${tag}`;

/** The link in the newest development email to this address. */
async function emailedLink(address: string, page: string) {
  const suffix = `_${address.replace(/[^a-z0-9]/gi, '_')}.html`;
  let link = '';
  await expect
    .poll(
      () => {
        const html = readdirSync(emailFolder())
          .filter((file) => file.endsWith(suffix))
          .map((file) => readFileSync(join(emailFolder(), file), 'utf8'))
          .findLast((body) => body.includes(`/${page}?`));
        link = html ? (new RegExp(`/${page}\\?token=[^"]+`).exec(html)?.[0] ?? '') : '';
        return link;
      },
      { timeout: 20_000 },
    )
    .not.toBe('');
  return link;
}

async function attachAll(page: Page) {
  for (const input of await page.locator('input[type=file]').all()) {
    await input.setInputFiles({ name: 'مستند.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 test') });
  }
}

function totp(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = (hash.at(-1) ?? 0) & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('a brokerage applies and real files reach the API', async ({ page }) => {
  await page.goto('/apply?role=brokerage');
  for (const [name, value] of Object.entries({
    ownerFullName: 'Mona Karim', ownerEmail: owner, ownerPassword: PASSWORD,
    officialEmail: 'info@example.com', address: 'New Cairo',
  })) await page.locator(`input[name=${name}]`).fill(value);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('input[type=file]')).toHaveCount(4);
  for (const [name, value] of Object.entries({
    legalName: company, commercialRegisterNo: `CR-${tag}`, taxCardNo: '482-910', phoneNumber: '+20 100 554 2190', goeicRegistryNo: 'G-77',
  })) await page.locator(`input[name=${name}]`).fill(value);
  await attachAll(page);
  await page.getByRole('button', { name: 'Submit for Verification' }).click();
  await expect(page.getByRole('heading', { name: 'Application Received' })).toBeVisible();
  await page.getByRole('link', { name: 'Follow my application' }).click();
  await expect(page.getByRole('heading', { name: 'We Have Your Application' })).toBeVisible();
});

test('the emailed link confirms the address', async ({ page }) => {
  await page.goto(await emailedLink(owner, 'verify-email'));
  await expect(page.getByText('Your email is confirmed.')).toBeVisible();
});

test('an administrator rejects, the owner corrects, the administrator approves', async ({ browser, request }) => {
  const admin = await (await browser.newContext()).newPage();
  await signInAdmin(admin);
  await admin.waitForURL(/\/admin$/);
  await openSection(admin, 'Companies', 'All Companies');
  await admin.getByRole('searchbox', { name: 'Search by name' }).fill(company);
  await admin.getByRole('button', { name: 'Search' }).click();
  await admin.getByRole('link', { name: `Review: ${company}` }).click();

  const file = admin.getByRole('link', { name: /^Open/ }).first();
  const download = await admin.request.get((await file.getAttribute('href')) ?? '');
  expect(await download.text()).toBe('%PDF-1.7 test');

  await admin.getByRole('button', { name: 'Start Review' }).click();
  await expect(admin.getByText('Under review')).toBeVisible();
  await admin.getByRole('button', { name: 'Reject' }).click();
  await admin.getByLabel('Reason').fill('The tax card has expired');
  await admin.getByRole('dialog', { name: 'Reject This Application' }).getByRole('button', { name: 'Reject' }).click();
  await expect(admin.getByText('Rejected')).toBeVisible();

  const page = await (await browser.newContext()).newPage();
  await signIn(page, owner);
  await expect(page.getByText('The tax card has expired')).toBeVisible();
  await page.locator('label', { hasText: 'Tax Card' }).locator('input[type=file]').setInputFiles({
    name: 'tax-2027.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 new'),
  });
  await expect(page.getByText('Document received.')).toBeVisible();
  await page.getByLabel('Tax Card Number').fill('999-111');
  await page.getByRole('button', { name: 'Send Application Again' }).click();
  await expect(page.getByRole('heading', { name: 'We Have Your Application' })).toBeVisible();

  await admin.reload();
  await expect(admin.getByText('999-111')).toBeVisible();
  await expect(admin.getByText('tax-2027.pdf')).toBeVisible();
  await admin.getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByText('Approved')).toBeVisible();
  await admin.getByRole('switch', { name: 'VIP company' }).click();
  await expect(admin.getByText('VIP', { exact: true })).toBeVisible();
  // The next test builds a role, which the free plan does not include.
  await grantPlan(request, /[0-9a-f-]{36}/.exec(admin.url())?.[0] ?? '', 'BRK_BUSINESS');

  await page.reload();
  await expectCompanyHome(page);
});

test('the owner builds a role, a team, and invites an employee who joins with it', async ({ browser, allowConsoleErrors }) => {
  // At the end the employee is deactivated, which ends the session.
  allowConsoleErrors(/401 .*auth\/(me|refresh)/);
  const page = await (await browser.newContext()).newPage();
  await signIn(page, owner);

  await openSection(page, 'Company & Team', 'Permissions');
  await page.getByRole('button', { name: 'New Role' }).click();
  await page.getByLabel('Role name').fill('Coordinator');
  await page.getByRole('group', { name: 'Team' }).getByLabel('View Team Members').check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: /Coordinator/ })).toBeVisible();

  await openSection(page, 'Company & Team', 'Team');
  await page.getByRole('tab', { name: 'Teams' }).click();
  await page.getByRole('button', { name: 'New Team' }).click();
  await page.getByLabel('Name', { exact: true }).fill('North Coast');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'North Coast' })).toBeVisible();

  await page.getByRole('button', { name: 'Invite Employee' }).click();
  const dialog = page.getByRole('dialog', { name: 'Invite an Employee' });
  await dialog.getByLabel('Name').fill('Karim Adel');
  await dialog.getByLabel('Email').fill(employee);
  await dialog.getByLabel('Job title').fill('Coordinator');
  await dialog.getByLabel('Role').selectOption({ label: 'Coordinator' });
  await dialog.getByLabel('Team').selectOption({ label: 'North Coast' });
  await dialog.getByRole('button', { name: 'Send Invitation' }).click();
  await expect(dialog).toBeHidden();

  const joiner = await (await browser.newContext()).newPage();
  await joiner.goto(await emailedLink(employee, 'accept-invitation'));
  await joiner.getByLabel('Password').fill(PASSWORD);
  await joiner.getByRole('button', { name: 'Create Account' }).click();
  await expect(joiner.getByText('Your account is ready.')).toBeVisible();

  await signIn(joiner, employee);
  await expect(joiner).toHaveURL(/\/portal\/team$/);
  await expect(joiner.getByRole('button', { name: 'Invite Employee' })).toHaveCount(0);
  await expect(joiner.getByRole('link', { name: 'Permissions' })).toHaveCount(0);
  await joiner.goto('/portal/roles');
  await expect(joiner.getByRole('heading', { name: 'You Do Not Have Access' })).toBeVisible();
  await joiner.goto('/admin');
  await expect(joiner).toHaveURL(/\/portal\/team$/);

  await page.reload();
  await page.getByRole('button', { name: 'Manage: Karim Adel' }).click();
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await page.getByLabel('View Roles').selectOption({ label: 'Allow' });
  await page.getByRole('tabpanel', { name: 'Permissions' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await joiner.goto('/portal/roles');
  await expect(joiner.getByRole('link', { name: 'Permissions' })).toBeVisible();

  await page.getByRole('tab', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog', { name: 'Deactivate: Karim Adel' }).getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Deactivated', { exact: true })).toBeVisible();
  await joiner.reload();
  await expect(joiner.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});

const ADMIN_PAGES = ['/admin', '/admin/verification', '/admin/companies', '/admin/settings', '/account/security'];
const COMPANY_PAGES = ['/portal/team', '/portal/roles'];

for (const locale of LOCALES) {
  test(`admin and company pages have a sound layout in ${locale}`, async ({ browser }, info) => {
    const open = async (login: (page: Page) => Promise<void>, paths: string[]) => {
      const page = await (await browser.newContext()).newPage();
      await login(page);
      await expect(page).toHaveURL(/\/(admin|portal\/brokerage)$/);
      await checkPages(page, paths, locale, (name) => info.outputPath(name));
    };
    await Promise.all([
      open(signInAdmin, ADMIN_PAGES),
      open((page) => signIn(page, owner), COMPANY_PAGES),
    ]);
  });
}

test('password reset, then two-step sign-in', async ({ page, allowConsoleErrors }) => {
  // The old password is refused, and turning two-step sign-in on ends every session.
  allowConsoleErrors(/401 .*auth\/(login|logout)$/);
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(owner);
  await page.getByRole('button', { name: 'Send Link' }).click();
  await expect(page.getByText('a link is on its way')).toBeVisible();
  const newPassword = 'An0ther!Passw0rd';
  await page.goto(await emailedLink(owner, 'reset-password'));
  await page.getByLabel('New password').fill(newPassword);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Your password changed.')).toBeVisible();

  await signIn(page, owner, PASSWORD);
  await expect(page.getByRole('alert')).toContainText('not correct');
  await signIn(page, owner, newPassword);
  await expectCompanyHome(page);
  await page.goto('/account/security');
  await page.getByRole('button', { name: 'Turn On' }).click();
  const secret = (await page.locator('bdi.break-all').innerText()).trim();
  await page.getByLabel('6-digit code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();

  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await signIn(page, owner, newPassword);
  await page.getByLabel('6-digit code').fill(totp(secret));
  await page.getByRole('button', { name: 'Verify' }).click();
  await expectCompanyHome(page);
});

test('an expired access cookie renews without interrupting the user', async ({ page, context, allowConsoleErrors }) => {
  // Without cookies, the live notifications are refused as well.
  allowConsoleErrors(/401 /, /hubs\/notifications.* failed: HTTP Authentication failed/);
  await signInAdmin(page);
  await expect(page.getByText('Active brokers')).toBeVisible();
  await context.clearCookies({ name: 'app_auth' });
  await page.reload();
  await expect(page.getByText('Active brokers')).toBeVisible();
  await context.clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin$/);
});
