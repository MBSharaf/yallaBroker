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
      features: ['Unlimited Projects & Seats', 'Dedicated Account Manager'],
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

test('prices switch between developers and brokerages', async ({ page }) => {
  await stubPricingApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Growth' })).toBeVisible();
  await page.getByRole('button', { name: 'Brokerages' }).click();
  await expect(page.getByRole('heading', { name: 'VIP' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Growth' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Choose VIP' }).click();
  await expect(page).toHaveURL('/apply?role=brokerage');
  await expect(page.getByRole('radio', { name: 'I am a brokerage' })).toBeChecked();
});

test('the prices page shows the prices of the country that the visitor picks', async ({ page }) => {
  // The real API: the seeded prices.
  await page.goto('/prices');
  await page.getByRole('button', { name: 'Egypt' }).click();
  await expect(page.getByText('11,400', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Saudi' }).click();
  await expect(page.getByText('2,500', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Quick alert 2,500 SAR/ })).toBeVisible();
});

test('the side menu opens every page and Escape closes it', async ({ page }) => {
  await stubPricingApi(page);
  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto('/');
  const button = page.locator('summary[aria-label=Menu]');
  const inMenu = page.getByRole('navigation', { name: 'Company', exact: true }).getByRole('link', { name: 'About us' });
  await button.click();
  await expect(inMenu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(inMenu).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  await inMenu.click();
  await expect(page).toHaveURL('/about');
  await expect(inMenu).toBeHidden();
});

test('language and look change in place and stay after a reload', async ({ page }) => {
  await stubPricingApi(page);
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'Switch between light and dark' }).click();
  await page.getByRole('banner').getByRole('button', { name: 'التحويل للعربي' }).click();
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('مكان واحد');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    // A browser's translator once rewrote the Arabic of the site into nonsense.
    await expect(page.locator('html')).toHaveAttribute('translate', 'no');
    await expect(page.locator('html')).toHaveClass(/dark/);
  }
});

test('the short form carries the name and number to the call page', async ({ page }) => {
  await stubPricingApi(page);
  await page.goto('/');
  await page.getByLabel('Your name').fill('Salma Adel');
  await page.getByLabel('Mobile number').fill('01001234567');
  await page.getByRole('button', { name: 'Request a call' }).click();
  // Nothing personal in the address.
  await expect(page).toHaveURL('/call');
  await expect(page.getByLabel('Your name')).toHaveValue('Salma Adel');
  await expect(page.getByLabel('Mobile number')).toHaveValue('01001234567');
});

test('an unknown address shows the not-found page', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
