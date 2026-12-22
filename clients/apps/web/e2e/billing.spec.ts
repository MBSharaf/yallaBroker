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
    await page.goto('/');
    await page.locator('#pricing').scrollIntoViewIfNeeded();
    await page.locator('#pricing').getByRole('tab', { name: /Brokerages/ }).click();
    await expect(page.locator('#pricing').getByText(price).first()).toBeVisible();
  });

  test(`a company from ${country} pays the price of its own country at ${width}px and gets the plan`, async ({ request, browser }) => {
    test.setTimeout(90_000);
    const owner = `pay.${country.toLowerCase()}.${tag}@example.com`;
    await approvedCompany(request, 2, `Pay ${country} ${tag}`, owner, country);
    const page = await (await browser.newContext({ viewport, extraHTTPHeaders: { 'X-Test-Country': elsewhere } })).newPage();
    await signIn(page, owner);
    await page.waitForURL(/\/portal\/brokerage$/);

    await page.goto('/portal/billing');
    const pay = page.getByRole('button', { name: 'Pay via Paymob' });
    const card = page.locator('div').filter({ has: page.getByRole('heading', { name: 'Pro', exact: true }) }).filter({ has: pay }).last();
    await expect(card.getByText(price).first()).toBeVisible();
    await card.getByRole('button', { name: 'Pay via Paymob' }).click();

    await page.waitForURL(/\/billing\/success\?tx=/);
    await expect(page.getByRole('heading', { name: 'Awaiting Signed Paymob Confirmation...' })).toBeVisible();
    await page.getByRole('button', { name: /Simulate Signed Paymob Payment/ }).click();
    await expect(page.getByRole('heading', { name: 'Payment Verified & Subscription Activated!' })).toBeVisible();
    await expect(page.getByText(price).first()).toBeVisible();
    await expectSoundLayout(page);

    await page.getByRole('link', { name: 'Back to Subscription & Billing' }).click();
    await expect(page.getByRole('heading', { name: 'Active Plan: BRK_PRO' })).toBeVisible();
    await expect(page.getByText('Current', { exact: true })).toBeVisible();
    await expectSoundLayout(page);

    await setLocale(page, 'ar');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'باقتك النشطة: BRK_PRO' })).toBeVisible();
    await expectSoundLayout(page);
  });
}
