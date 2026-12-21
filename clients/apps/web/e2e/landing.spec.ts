import { expect, test, type Page } from '@playwright/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

const MOCK_EG_PRICING = {
  detectedCountryCode: 'EG',
  resolvedCountryCode: 'EG',
  currency: 'EGP',
  isFallbackToDefault: false,
  plans: [
    { planCode: 'starter', audience: 'developer', displayNameEn: 'Starter', displayNameAr: 'بداية', amount: 8550, regularAmount: 11400, currency: 'EGP', startsAt: false, isHighlighted: false, isFallbackPrice: false },
    { planCode: 'growth', audience: 'developer', displayNameEn: 'Growth', displayNameAr: 'نمو', amount: 16500, regularAmount: 22000, currency: 'EGP', startsAt: false, isHighlighted: true, isFallbackPrice: false },
    { planCode: 'enterprise', audience: 'developer', displayNameEn: 'Enterprise', displayNameAr: 'كبار المطورين', amount: 36000, regularAmount: 48000, currency: 'EGP', startsAt: true, isHighlighted: false, isFallbackPrice: false },
    { planCode: 'free', audience: 'brokerage', displayNameEn: 'Free', displayNameAr: 'مجانية', amount: 0, regularAmount: null, currency: 'EGP', startsAt: false, isHighlighted: false, isFallbackPrice: false },
    { planCode: 'pro', audience: 'brokerage', displayNameEn: 'Pro', displayNameAr: 'برو', amount: 2550, regularAmount: 3400, currency: 'EGP', startsAt: false, isHighlighted: false, isFallbackPrice: false },
    { planCode: 'business', audience: 'brokerage', displayNameEn: 'Business', displayNameAr: 'بيزنس', amount: 5550, regularAmount: 7400, currency: 'EGP', startsAt: false, isHighlighted: false, isFallbackPrice: false },
    { planCode: 'vip', audience: 'brokerage', displayNameEn: 'VIP', displayNameAr: 'VIP', amount: 8550, regularAmount: 11400, currency: 'EGP', startsAt: false, isHighlighted: true, isFallbackPrice: false },
  ],
};

async function stubPricingApi(page: Page) {
  await page.route('**/api/v1/pricing/plans*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_EG_PRICING) }),
  );
}

for (const locale of LOCALES) {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`landing ${locale} ${name}: sound layout`, async ({ page }, info) => {
      await stubPricingApi(page);
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setLocale(page, locale);
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expectSoundLayout(page);
      await page.screenshot({ path: info.outputPath(`landing-${locale}-${name}.png`), fullPage: true });
    });
  }
}

test('pricing switches between developers and brokerages', async ({ page }) => {
  await stubPricingApi(page);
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
  await stubPricingApi(page);
  await page.setViewportSize(VIEWPORTS.desktop);
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Brokerages' }).click();
  await expect(page.getByRole('tab', { name: 'Brokerages' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#pricing')).toBeInViewport();
});

test('plans reveal on scroll and end fully visible', async ({ page }) => {
  await stubPricingApi(page);
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto('/');
  const card = page.getByRole('heading', { name: 'Growth' }).locator('../..');
  await expect(card).toBeAttached();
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
