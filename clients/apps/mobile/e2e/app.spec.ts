import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Against the running API and its real database. Skipped, never counted as passed, without it. */
const API = 'http://localhost:5080';
const PASSWORD = 'Str0ng!Passw0rd';
const env = readFileSync(join(__dirname, '../../../../.env'), { encoding: 'utf8', flag: 'a+' });
const setting = (name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(env)?.[1]?.trim() ?? '';

const tag = Date.now().toString(36);
const owner = `mobile.${tag}@example.com`;
const company = `Mobile Homes ${tag}`;

test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ page, request }) => {
  const up = await request.get(`${API}/health/ready`).then((r) => r.ok(), () => false);
  test.skip(!up, 'The API is not running');
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${API}${url.pathname}${url.search}` }) });
  });
  await page.goto('/');
});

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });

async function expectNoSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
}

test('a developer applies from the phone and uploads real files', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
  await shot(page, 'sign-in');
  await page.getByRole('button', { name: /Apply/ }).click();
  for (const [label, value] of Object.entries({
    'Your Full Name': 'Salma Adel', 'Your Work Email': owner, Password: PASSWORD, 'Company Official Email': 'info@example.com',
    'Company Address': 'Sheikh Zayed', 'Company Legal Name': company, 'Commercial Register No.': `M-${tag}`,
    'Tax Card Number': '482-911', 'Official WhatsApp / Phone': '+20 100 554 2191',
  })) await page.getByRole('textbox', { name: label, exact: true }).fill(value);
  await shot(page, 'apply');
  await page.getByRole('button', { name: 'Continue' }).click();

  const choose = page.getByRole('button', { name: /^Choose File/ });
  await expect(choose.first()).toBeVisible();
  await shot(page, 'application-missing');
  for (let left = await choose.count(); left > 0; left--) {
    const chooser = page.waitForEvent('filechooser');
    await choose.first().click();
    await (await chooser).setFiles({ name: 'مستند.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 test') });
    await expect(choose).toHaveCount(left - 1);
  }
  await expect(page.getByText('We Have Your Application').filter({ visible: true })).toBeVisible();
  await shot(page, 'application-received');
});

test('an administrator approves the company from the phone', async ({ page }) => {
  await signIn(page, setting('PLATFORM_ADMIN_EMAIL'), setting('PLATFORM_ADMIN_PASSWORD'));
  await page.getByRole('button', { name: `Review: ${company}` }).click();
  await expect(page.getByText('482-911').filter({ visible: true })).toBeVisible();
  await shot(page, 'company');
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('button', { name: 'Suspend' })).toBeVisible();
});

test('the owner runs the inventory from the phone', async ({ page }) => {
  await signIn(page, owner);
  await page.getByRole('tab', { name: /Projects/ }).click();
  await page.getByRole('button', { name: 'New Project' }).click();
  for (const [label, value] of Object.entries({ 'Project name': 'Bay View', City: 'Alamein', Area: 'North Coast' })) {
    await page.getByRole('textbox', { name: label, exact: true }).fill(value);
  }
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Open: Bay View' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('button', { name: 'Archive' })).toBeVisible();

  await page.getByRole('button', { name: 'Upload Price Sheet' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload Price Sheet' }).click();
  const csv = 'كود الوحدة,النوع,المساحة,السعر,الحالة\nC-1,شاليه,90,"4,500,000",متاح\nC-2,شاليه,110,5200000,محجوز';
  await (await chooser).setFiles({ name: 'أسعار.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByText('2 new').filter({ visible: true })).toBeVisible();
  await shot(page, 'import');
  await page.getByRole('button', { name: 'Save 2 Units' }).click();
  await expect(page.getByText('Done. 2 units were updated.').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Manage: C-1' }).click();
  await page.getByRole('textbox', { name: 'Price (EGP)' }).fill('4700000');
  await page.getByRole('button', { name: 'Save Price' }).click();
  await expect(page.getByText('EGP 4.5M › EGP 4.7M').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sold', exact: true }).click();
  await expect(page.getByText(/^Sold ·/).filter({ visible: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await shot(page, 'unit');
  await page.getByRole('button', { name: 'Close' }).click();
  await shot(page, 'project');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('tab', { name: /Overview/ }).click();
  await expect(page.getByText('1 sold').filter({ visible: true })).toBeVisible();
  await shot(page, 'overview');
});

test('the owner manages the team, in Arabic too', async ({ page }) => {
  await signIn(page, owner);
  await page.getByRole('tab', { name: /Team/ }).click();
  await expect(page.getByRole('button', { name: /Salma Adel/ })).toBeVisible();
  await page.getByRole('button', { name: /Invite/ }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Karim Adel');
  await page.getByRole('textbox', { name: 'Email' }).fill(`karim.${tag}@example.com`);
  await page.getByRole('textbox', { name: 'Job Title' }).fill('Sales');
  await page.getByRole('radiogroup').getByRole('button').last().click();
  await shot(page, 'invite');
  await page.getByRole('button', { name: 'Send Invitation' }).click();
  await expect(page.getByText('Karim Adel').filter({ visible: true })).toBeVisible();
  await shot(page, 'team');

  await page.getByRole('button', { name: /Salma Adel/ }).click();
  await expect(page.getByText('Permissions', { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Team', exact: true }).click();
  await expect(page.getByRole('button', { name: /: Allow$/ }).first()).toBeVisible();
  await shot(page, 'member');
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('tab', { name: /Account/ }).click();
  await expect(page.getByText('This device').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.getByRole('button', { name: 'تسجيل الخروج' })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await shot(page, 'account-ar');

  await page.getByRole('button', { name: 'افتح معاينة التصميم' }).click();
  await expect(page.getByText('زايد هايتس 3').filter({ visible: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await shot(page, 'inventory-ar');
  await page.getByRole('tab', { name: /CILs/ }).click();
  await page.getByRole('button', { name: 'توثيق CIL' }).click();
  await expect(page.getByText('تم توثيق العميل').filter({ visible: true })).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, 'cil-ar');
});
