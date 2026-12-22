import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_EMAIL, emailFolder } from '../../../e2e/test-api';
import { expect, test } from '../../../e2e/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

/** The about, contact and policy pages. The contact form writes to the real API. */
const PAGES = ['about', 'contact', 'privacy', 'terms', 'refunds', 'cookies', 'acceptable-use', 'data-deletion'];

for (const locale of LOCALES) {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`company pages ${locale} ${name}: sound layout`, async ({ page }, info) => {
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
    ['About Us', 'About Us'],
  ] as const) {
    await footer.getByRole('link', { name: link, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeInViewport();
  }
});

test('a visitor writes to the platform and the email arrives', async ({ page }) => {
  const text = `We paid twice for one month ${Date.now().toString(36)}`;
  await page.goto('/contact?topic=billing');
  await expect(page.getByLabel('Subject')).toHaveValue('billing');
  await page.getByLabel('Your Name').fill('Salma Adel');
  await page.getByLabel('Your Email').fill('salma@example.com');
  await page.getByLabel('Your Message').fill(text);
  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(page.getByRole('heading', { name: 'We Have Your Message' })).toBeVisible();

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
});
