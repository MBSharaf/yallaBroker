import { expect, test, type Page } from '@playwright/test';
import { API, approvedCompany, checkPages, signIn } from './api';
import { LOCALES } from './viewports';

/** Phase 8 against the running API. Without it these tests are skipped, never counted as passed. */
test.describe.configure({ mode: 'serial', timeout: 150_000 });

const tag = Date.now().toString(36);
const owner = `dev.${tag}@example.com`;
const brokerage = `Horizon ${tag}`;
let projectUrl = '';

test.beforeAll(async ({ request }) => {
  const up = await request.get(`${API}/health/ready`).then((r) => r.ok(), () => false);
  test.skip(!up, 'The API is not running');
  await approvedCompany(request, 1, `Palm Homes ${tag}`, owner);
  await approvedCompany(request, 2, brokerage, `broker.${tag}@example.com`);
});

async function openProject(page: Page) {
  await signIn(page, owner);
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await page.goto(projectUrl);
}

const sheet = (text: string) => ({ name: 'أسعار.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });

test('a developer adds a project, publishes it and adds a unit', async ({ page }) => {
  await signIn(page, owner);
  await page.getByRole('link', { name: 'Projects', exact: true }).click();
  await page.getByRole('button', { name: 'New Project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New Project' });
  await dialog.getByLabel('Project name').fill('Palm Crest East');
  await dialog.getByLabel('City').fill('Cairo');
  await dialog.getByLabel('Area').fill('New Cairo');
  await dialog.getByLabel('Down payment (%)').fill('10');
  await dialog.getByLabel('Installments (years)').fill('8');
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: 'Palm Crest East' })).toBeVisible();
  await page.waitForURL(/projects\/[0-9a-f-]+$/);
  projectUrl = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'New Unit' }).click();
  const unit = page.getByRole('dialog', { name: 'New Unit' });
  await unit.getByLabel('Unit code').fill('A-101');
  await unit.getByLabel('Price (EGP)').fill('7500000');
  await unit.getByLabel('Area (m²)').fill('165');
  await unit.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'EGP 7,500,000' })).toBeVisible();
});

test('a price sheet is reviewed, corrected and saved', async ({ page }) => {
  await openProject(page);
  await page.getByRole('link', { name: 'Upload Price Sheet' }).click();
  await page.locator('input[type=file]').setInputFiles({ ...sheet('x'), name: 'photo.png' });
  await expect(page.getByText('Choose an XLSX or CSV file.')).toBeVisible();

  await page.locator('input[type=file]').setInputFiles(
    sheet('كود الوحدة,النوع,المساحة,السعر الإجمالي,الحالة\nA-101,شقة,165,"7,900,000",متاح\nV-12,فيلا,320,24500000,محجوز\nX-1,شقة,100,abc,متاح'),
  );
  await expect(page.getByText('1 new', { exact: true })).toBeVisible();
  await expect(page.getByText('The price is not a number.')).toBeVisible();
  const save = page.getByRole('button', { name: 'Save 2 Units' });
  await expect(save).toBeDisabled();
  await page.getByLabel('Skip the 1 rows with errors').check();
  await save.click();
  await page.getByRole('dialog', { name: 'Save These Changes?' }).getByRole('button').last().click();
  await expect(page.getByText('Done. 2 units were updated.')).toBeVisible();

  await page.getByRole('link', { name: 'Units', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'EGP 7,900,000' })).toBeVisible();
  await page.getByRole('button', { name: 'Manage: A-101' }).click();
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByText(/price sheet/)).toBeVisible();
});

test('price, status and visibility change from the unit window', async ({ page }) => {
  await openProject(page);
  const manage = page.getByRole('button', { name: 'Manage: A-101' });
  await manage.click();
  await page.getByLabel('Price (EGP)').fill('8000000');
  await page.getByRole('button', { name: 'Save Price' }).click();
  await expect(page.getByRole('cell', { name: 'EGP 8,000,000' })).toBeVisible();

  await manage.click();
  await page.getByRole('tab', { name: 'Who Can See It' }).click();
  await page.getByRole('radio', { name: 'Platform VIP first' }).click();
  await page.getByLabel('For how long?').selectOption({ label: '48 hours' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('cell', { name: /Platform VIP first/ })).toBeVisible();

  await manage.click();
  await page.getByRole('dialog').getByRole('combobox', { name: 'Status' }).selectOption({ label: 'Sold' });
  await page.getByRole('button', { name: 'Save Status' }).click();
  await expect(page.getByRole('cell', { name: /^Sold/ })).toBeVisible();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByText('1 sold')).toBeVisible();
});

test('a private partner is found by name, added and removed', async ({ page }) => {
  await signIn(page, owner);
  await page.getByRole('link', { name: 'VIP Partners', exact: true }).click();
  await page.getByLabel('Brokerage name').fill(brokerage);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('button', { name: `Add: ${brokerage}` }).click();
  await page.getByRole('button', { name: `Remove: ${brokerage}` }).click();
  await expect(page.getByText('No partners yet.', { exact: false })).toBeVisible();
});

test('the WhatsApp message leads to a public page without private details', async ({ page, browser }) => {
  await openProject(page);
  await page.getByRole('button', { name: 'New Unit' }).click();
  const unit = page.getByRole('dialog', { name: 'New Unit' });
  await unit.getByLabel('Unit code').fill('B-7');
  await unit.getByLabel('Price (EGP)').fill('6000000');
  await unit.getByLabel('Area (m²)').fill('120');
  await unit.getByRole('button', { name: 'Save' }).click();
  await expect(unit).toBeHidden();

  await page.getByRole('button', { name: 'WhatsApp Message' }).click();
  const dialog = page.getByRole('dialog', { name: 'Message for Your WhatsApp Groups' });
  await expect(dialog.getByText('Prices from EGP 6,000,000')).toBeVisible();
  await expect(dialog.getByText('B-7')).toHaveCount(0);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/p/${projectUrl.split('/').pop()}`);
  await expect(visitor.getByRole('heading', { name: 'Palm Crest East' })).toBeVisible();
  await expect(visitor.getByText('EGP 6,000,000')).toBeVisible();
  await visitor.getByRole('link', { name: 'Register Your Company' }).click();
  await expect(visitor).toHaveURL(/\/apply/);
  await visitor.goto('/p/00000000-0000-0000-0000-000000000000');
  await expect(visitor.getByRole('heading', { name: 'This Project Is Not Available' })).toBeVisible();
});

for (const locale of LOCALES) {
  test(`developer pages have a sound layout in ${locale}`, async ({ page }, info) => {
    await signIn(page, owner);
    await expect(page.getByRole('navigation')).toBeVisible();
    const id = projectUrl.split('/').pop();
    const paths = ['/portal/overview', '/portal/projects', projectUrl, `${projectUrl}/import`, '/portal/partners', '/portal/profile', `/p/${id}`];
    await checkPages(page, paths, locale, (name) => info.outputPath(name.replaceAll(id ?? '', 'id')));
  });
}
