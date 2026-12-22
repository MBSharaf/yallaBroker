import { expect, test } from '../../../e2e/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

const SCREENS = [
  '/design/developer',
  '/design/developer/import',
  '/design/developer/inbox',
  '/design/developer/vip',
  '/design/brokerage',
  '/design/brokerage/project',
  '/design/brokerage/cils',
  '/design/admin',
];

for (const locale of LOCALES) {
  for (const path of SCREENS) {
    test(`${path} ${locale}: sound layout on every screen size`, async ({ page }, info) => {
      await setLocale(page, locale);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      for (const [name, viewport] of Object.entries(VIEWPORTS)) {
        await page.setViewportSize(viewport);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectSoundLayout(page);
        if (name === 'desktop' || name === 'mobile') {
          const file = `${path.slice(8).replaceAll('/', '-')}-${locale}-${name}.png`;
          await page.screenshot({ path: info.outputPath(file), fullPage: true });
        }
      }
    });
  }
}

test('an Excel sheet changes nothing until it is confirmed', async ({ page }) => {
  await page.goto('/design/developer/import');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(page.getByText('Choose an XLSX or CSV file.')).toBeVisible();
  await input.setInputFiles({ name: 'Q4.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  await expect(page.getByRole('row')).toHaveCount(6);
  await page.getByRole('button', { name: 'Publish 5 Changes' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('Published.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Publish 5 Changes' }).click();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Published.')).toBeVisible();
});

test('an employee can reply only after taking over, and can hand back', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/design/developer/inbox');
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
  await page.getByRole('button', { name: 'Take Over Chat' }).click();
  await page.getByPlaceholder('Reply as the sales team…').fill('The director approved 3%.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'The director approved 3%.' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Hand Back to AI' }).click();
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
});

test('inventory filters, then a CIL locks once', async ({ page }) => {
  await page.goto('/design/brokerage');
  await page.getByRole('button', { name: '48h VIP early access' }).click();
  await expect(page.getByRole('status').filter({ hasText: '2 projects' })).toBeVisible();
  await page.getByRole('link', { name: 'View Units: Zayed Heights III' }).click();
  await page.getByLabel('Bedrooms').selectOption('3');
  await expect(page.getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Lock CIL: PC-A104' }).click();
  await expect(page.getByText('CIL locked', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lock CIL: PC-A104' })).toHaveCount(0);
});

test('the certificate follows the selected client', async ({ page }) => {
  await page.goto('/design/brokerage/cils');
  await page.getByRole('button', { name: /Mona Karim/ }).click();
  await expect(page.getByText('EGP 342,000')).toBeVisible();
});

test('a booked day offers no second ad', async ({ page }) => {
  await page.goto('/design/admin');
  const open = page.getByRole('button', { name: /^Available Slot/ });
  await expect(open).toHaveCount(5);
  await open.first().click();
  await expect(page.getByRole('radio', { name: 'Zayed Heights III' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Book This Day' }).click();
  await expect(open).toHaveCount(4);
});
