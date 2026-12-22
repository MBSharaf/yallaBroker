import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_EMAIL, emailFolder } from '../../../e2e/test-api';
import { expect, test } from '../../../e2e/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

/** Every public page except the home page. Prices and messages go through the real API. */
const PAGES = [
  'developers', 'brokerages', 'prices', 'faqs', 'about', 'contact', 'call', 'project-example', 'sign-in', 'forgot-password',
  'privacy', 'terms', 'refunds', 'cookies', 'acceptable-use', 'data-deletion',
];

for (const locale of LOCALES) {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`public pages ${locale} ${name}: sound layout`, async ({ page }, info) => {
      test.setTimeout(120_000);
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setLocale(page, locale);
      for (const address of PAGES) {
        await page.goto(`/${address}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expectSoundLayout(page);
        await page.screenshot({ path: info.outputPath(`${address}-${locale}-${name}.png`), fullPage: true });
      }
    });
  }
}

test('footer links open each page at its top', async ({ page }) => {
  await page.goto('/contact');
  const footer = page.getByRole('contentinfo');
  for (const [link, heading] of [
    ['Privacy', 'Privacy Policy'],
    ['Refunds', 'Refund and Cancellation Policy'],
    ['About us', 'One place for both sides'],
  ] as const) {
    await footer.getByRole('link', { name: link, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeInViewport();
  }
});

/** The email that the platform team receives for a message. */
async function expectEmail(text: string) {
  const suffix = `_${ADMIN_EMAIL.replace(/[^a-z0-9]/gi, '_')}.html`;
  await expect
    .poll(
      () =>
        existsSync(emailFolder()) && // made with the first email
        readdirSync(emailFolder())
          .filter((file) => file.endsWith(suffix))
          .some((file) => readFileSync(join(emailFolder(), file), 'utf8').includes(text)),
      { timeout: 20_000 },
    )
    .toBe(true);
}

test('a visitor writes to the platform and the email arrives', async ({ page }) => {
  const text = `We paid twice for one month ${Date.now().toString(36)}`;
  await page.goto('/contact?topic=billing');
  await expect(page.getByLabel('Subject')).toHaveValue('billing');
  await page.getByLabel('Your name').fill('Salma Adel');
  await page.getByLabel('Email').fill('salma@example.com');
  await page.getByLabel('Your message').fill(text);
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByRole('heading', { name: 'We got your request' })).toBeVisible();
  await expectEmail(text);
});

test('a visitor asks for a call and the number arrives', async ({ page }) => {
  const phone = `0100${String(Date.now()).slice(-7)}`;
  await page.goto('/call');
  await page.getByLabel('Your name').fill('Salma Adel');
  await page.getByLabel('Email').fill('salma@example.com');
  await page.getByLabel('When should we call?').selectOption({ label: 'Morning' });
  await page.getByRole('button', { name: 'Request a call' }).click();
  await expect(page.getByText('This field is required.')).toBeVisible();

  await page.getByLabel('Mobile number').fill(phone);
  await page.getByRole('button', { name: 'Request a call' }).click();
  await expect(page.getByRole('heading', { name: 'We got your request' })).toBeVisible();
  await expectEmail(phone);
});
