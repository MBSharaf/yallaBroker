import type { Page } from '@playwright/test';
import { expect, test } from '../../../e2e/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

const MOCK_EG_BILLING_CATALOG = {
  resolvedRegion: 'EG',
  currencyCode: 'EGP',
  currencySymbol: 'EGP',
  isGeoLocked: false,
  resolutionSource: 'CdnHeader',
  developerPlans: [
    {
      planCode: 'DEV_STARTER',
      audienceType: 1,
      nameEn: 'Starter',
      nameAr: 'بداية',
      descriptionEn: 'Up to 2 projects, 10 seats, 5,000 AI messages/mo.',
      descriptionAr: 'حتى مشروعين، 10 موظفين، 5,000 رسالة AI شهرياً.',
      includedSeats: 10,
      startsAt: false,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['Up to 2 Projects', '10 Staff Seats', '0% Sales Commission'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 15_200,
      actualAmount: 11_400,
      marketingDiscountBadge: '-25%',
    },
    {
      planCode: 'DEV_GROWTH',
      audienceType: 1,
      nameEn: 'Growth',
      nameAr: 'نمو',
      descriptionEn: 'Up to 6 projects, 30 seats, Commissions & VIP Partners.',
      descriptionAr: 'حتى 6 مشاريع، 30 موظفاً، العمولات وشركاء VIP.',
      includedSeats: 30,
      startsAt: false,
      isHighlighted: true,
      grantsPlatformVip: false,
      features: ['Up to 6 Projects', '30 Staff Seats', 'My VIP Partners Controls'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 29_300,
      actualAmount: 22_000,
      marketingDiscountBadge: '-25%',
    },
    {
      planCode: 'DEV_ENTERPRISE',
      audienceType: 1,
      nameEn: 'Enterprise',
      nameAr: 'كبار المطورين',
      descriptionEn: 'Unlimited projects & seats, 40,000 AI msgs/mo.',
      descriptionAr: 'مشاريع وموظفون بلا حدود، 40,000 رسالة AI شهرياً.',
      includedSeats: null,
      startsAt: true,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['Unlimited Projects & Seats', 'ERP / CRM API Integration'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 64_000,
      actualAmount: 48_000,
      marketingDiscountBadge: '-25%',
    },
  ],
  brokeragePlans: [
    {
      planCode: 'BRK_FREE',
      audienceType: 2,
      nameEn: 'Free',
      nameAr: 'مجانية',
      descriptionEn: 'Live marketplace access & certified CIL registration.',
      descriptionAr: 'تصفح المطورين والأسعار الحية وتوثيق CIL.',
      includedSeats: 5,
      startsAt: false,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['Live Developer Inventory', 'Certified CIL Registration'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: null,
      actualAmount: 0,
      marketingDiscountBadge: null,
    },
    {
      planCode: 'BRK_PRO',
      audienceType: 2,
      nameEn: 'Pro',
      nameAr: 'برو',
      descriptionEn: '15 broker seats & team pipeline tracking.',
      descriptionAr: '15 مقعد بروكر ومتابعة خط أعمال الفريق.',
      includedSeats: 15,
      startsAt: false,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['15 Broker Seats', 'Team Pipeline Supervision'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 4_550,
      actualAmount: 3_400,
      marketingDiscountBadge: '-25%',
    },
    {
      planCode: 'BRK_BUSINESS',
      audienceType: 2,
      nameEn: 'Business',
      nameAr: 'بيزنس',
      descriptionEn: '40 broker seats & custom RBAC Permission Builder.',
      descriptionAr: '40 مقعد بروكر وباني الصلاحيات المخصص.',
      includedSeats: 40,
      startsAt: false,
      isHighlighted: false,
      grantsPlatformVip: false,
      features: ['40 Broker Seats', 'Custom Permission Builder'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 9_850,
      actualAmount: 7_400,
      marketingDiscountBadge: '-25%',
    },
    {
      planCode: 'BRK_VIP',
      audienceType: 2,
      nameEn: 'VIP',
      nameAr: 'VIP',
      descriptionEn: '40 seats + 48h Early Access + Verified VIP Badge.',
      descriptionAr: '40 مقعداً + إطلاق مبكر 48 ساعة + شارة VIP.',
      includedSeats: 40,
      startsAt: false,
      isHighlighted: true,
      grantsPlatformVip: true,
      features: ['48h Platform VIP Early Access', 'Verified VIP Company Badge'],
      regionCode: 'EG',
      currencyCode: 'EGP',
      displayOriginalAmount: 15_200,
      actualAmount: 11_400,
      marketingDiscountBadge: '-25%',
    },
  ],
  addOns: [],
  launchBoosts: [],
};

async function stubPricingApi(page: Page) {
  await page.route('**/api/v1/billing/pricing*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_EG_BILLING_CATALOG),
    }),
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
  const card = page.getByRole('heading', { name: 'Growth' }).locator('../../..');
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
