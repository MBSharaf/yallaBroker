import { expect, test } from '@playwright/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

for (const locale of LOCALES) {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`landing ${locale} ${name}: sound layout`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setLocale(page, locale);
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      await expectSoundLayout(page);
      await page.screenshot({ path: info.outputPath(`landing-${locale}-${name}.png`), fullPage: true });
    });
  }
}

test('pricing switches between developers and brokerages', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Growth' })).toBeVisible();
  await page.getByRole('tab', { name: 'Brokerages' }).click();
  await expect(page.getByRole('heading', { name: 'VIP' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Growth' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Choose VIP' }).click();
  await expect(page).toHaveURL('/apply?role=brokerage');
  await expect(page.getByRole('radio', { name: 'Brokerage Company' })).toBeChecked();
});

test('the Brokerages nav link opens brokerage prices', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Brokerages' }).click();
  await expect(page.getByRole('tab', { name: 'Brokerages' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#pricing')).toBeInViewport();
});

test('plans reveal on scroll and end fully visible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto('/');
  const card = page.getByRole('heading', { name: 'Growth' }).locator('../..');
  expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
  await card.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 400);
  await expect.poll(() => card.evaluate((el) => el.style.opacity + el.style.transform)).toBe('');
  expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
});

test('an unknown address shows the not-found page', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
