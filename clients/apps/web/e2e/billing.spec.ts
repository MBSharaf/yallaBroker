import { expect, test } from '../../../e2e/test';
import { approvedCompany, signIn } from './api';
import { expectSoundLayout, setLocale } from './checks';

/** Billing stage B4: every region's price, and a payment from the plan to its active badge, with Paymob's sandbox. */
const tag = Date.now().toString(36);

/** BRK_PRO in docs/PAYMOB_BILLING_EXECUTION_PLAN.md. `elsewhere` is where the company's browser seems to be. */
const REGIONS = [
  { country: 'EG', price: /EGP.*3,400|3,400.*EGP/, elsewhere: 'DE', width: 1440 },
  { country: 'SA', price: /SAR.*490|490.*SAR/, elsewhere: 'EG', width: 768 },
  { country: 'AE', price: /AED.*590|590.*AED/, elsewhere: 'EG', width: 375 },
  { country: 'DE', price: /(\$|USD).*149|149.*(\$|USD)/, elsewhere: 'EG', width: 375 },
];

for (const { country, price, elsewhere, width } of REGIONS) {
  const viewport = { width, height: 900 };

  test(`a visitor from ${country} sees the prices of that region`, async ({ browser, allowConsoleErrors }) => {
    allowConsoleErrors(/401 .*auth\/me/); // no session
    const page = await (await browser.newContext({ viewport, extraHTTPHeaders: { 'X-Test-Country': country } })).newPage();
    await page.goto('/prices');
    await page.getByRole('button', { name: 'Brokerages' }).click();
    await expect(page.getByRole('article').filter({ hasText: 'Choose Pro' }).filter({ hasText: price })).toBeVisible();
  });

  test(`a company from ${country} pays the price of its own country at ${width}px and gets the plan`, async ({ request, browser }) => {
    test.setTimeout(90_000);
    // A card that is still fading in has too little contrast for a moment.
    const reducedMotion = 'reduce';
    const owner = `pay.${country.toLowerCase()}.${tag}@example.com`;
    await approvedCompany(request, 2, `Pay ${country} ${tag}`, owner, country);
    const page = await (await browser.newContext({ viewport, reducedMotion, extraHTTPHeaders: { 'X-Test-Country': elsewhere } })).newPage();
    await signIn(page, owner);
    await page.waitForURL(/\/portal\/brokerage$/);
    await page.goto('/portal/reports');
    await expect(page.getByRole('heading', { name: 'Upgrade your plan' })).toBeVisible();
    await expectSoundLayout(page);
    await page.getByRole('main').getByRole('link', { name: 'See the plans' }).click();
    await expect(page.getByText(price).first()).toBeVisible();
    await page.getByRole('button', { name: 'Choose this plan: Pro' }).click();

    await page.waitForURL(/\/billing\/success\?tx=/);
    await expect(page.getByRole('heading', { name: 'We are checking the payment' })).toBeVisible();
    await page.getByRole('button', { name: 'Go on without paying' }).click();
    await expect(page.getByRole('heading', { name: 'The payment arrived' })).toBeVisible();
    await expect(page.getByText(price).first()).toBeVisible();
    await expectSoundLayout(page);

    await page.getByRole('link', { name: 'Back to your plan' }).click();
    await expect(page.getByRole('main').getByText('Pro plan').first()).toBeVisible();
    await expect(page.getByText('Your plan', { exact: true })).toBeVisible();
    await expectSoundLayout(page);
    await page.goto('/portal/reports');
    await expect(page.getByRole('combobox', { name: /Date Range|Period/i })).toBeVisible();
    await page.goto('/portal/billing');

    await setLocale(page, 'ar');
    await page.reload();
    await expect(page.getByRole('main').getByText('باقة برو').first()).toBeVisible();
    await expectSoundLayout(page);
  });
}
