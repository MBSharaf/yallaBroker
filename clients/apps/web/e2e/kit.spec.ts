import type { Page } from '@playwright/test';
import { expect, test } from '../../../e2e/test';
import { expectSoundLayout, setLocale } from './checks';
import { LOCALES, VIEWPORTS } from './viewports';

async function openKit(page: Page) {
  await page.goto('/kit');
  await expect(page.getByTestId('lock-card')).toBeVisible();
}

for (const locale of LOCALES) {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`${locale} ${name}: fits, is accessible and loads brand fonts`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await setLocale(page, locale);
      await openKit(page);

      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
      await page.evaluate(() => document.fonts.ready);
      const families = await page.evaluate(() =>
        [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')),
      );
      expect(families).toContain('Plus Jakarta Sans');
      if (locale === 'ar') {
        expect(families).toEqual(expect.arrayContaining(['Cairo', 'IBM Plex Sans Arabic']));
      }

      const clippedLabels = await page
        .locator('aside a .truncate')
        .evaluateAll((labels) => labels.filter((l) => l.scrollWidth > l.clientWidth).length);
      expect(clippedLabels).toBe(0);
      await expectSoundLayout(page);

      await page.screenshot({ path: info.outputPath(`${locale}-${name}.png`), fullPage: true });
    });
  }
}

test('glass surfaces are really blurred in the production build', async ({ page }) => {
  await openKit(page);
  const filters = await page
    .locator('.yb-glass-card')
    .evaluateAll((cards) => cards.map((card) => getComputedStyle(card).backdropFilter));
  expect(new Set(filters)).toEqual(new Set(['blur(18px) saturate(1.6)']));
});

test('the active pill morphs to the chosen item', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await openKit(page);
  const pill = page.locator('aside [data-active-pill]');
  const target = page.locator('aside a[href="#cils"]');
  const top = async (l: typeof pill) => (await l.boundingBox())?.y ?? Number.NaN;

  const start = await top(pill);
  const end = await top(target);
  // Sample inside the page, frame by frame, so slow machines cannot miss the motion.
  const samples = await page.evaluate(async () => {
    const element = document.querySelector('aside [data-active-pill]');
    document.querySelector<HTMLElement>('aside a[href="#cils"]')?.click();
    const seen: number[] = [];
    for (const deadline = performance.now() + 900; performance.now() < deadline; ) {
      await new Promise(requestAnimationFrame);
      seen.push(element?.getBoundingClientRect().top ?? Number.NaN);
    }
    return seen;
  });

  expect(samples.some((y) => y > start + 5 && y < end - 5)).toBe(true);
  expect(samples.at(-1)).toBeCloseTo(end, 0);
});

test('cards lift on hover, settle back, and stay visible after the entrance', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await openKit(page);
  const card = page.locator('main .yb-interactive').nth(1);
  const y = () => card.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);

  await expect.poll(() => card.evaluate((el) => el.style.transform + el.style.opacity)).toBe('');
  await card.hover();
  await expect.poll(y).toBe(-4);
  await page.mouse.move(0, 0);
  await expect.poll(y).toBe(0);
});

test('the lock pulse leaves no inline styles behind', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await openKit(page);
  const card = page.getByTestId('lock-card');
  await card.getByRole('button').click();
  await expect.poll(() => card.evaluate((el) => el.style.transform)).not.toBe('');
  await expect.poll(() => card.evaluate((el) => el.style.transform + el.style.borderColor)).toBe('');
});

for (const locale of LOCALES) {
  test(`${locale} mobile drawer opens from the start edge`, async ({ page }, info) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    await setLocale(page, locale);
    await openKit(page);
    await page.getByRole('button', { name: locale === 'ar' ? 'فتح القائمة' : 'Open menu' }).click();
    const drawer = page.getByRole('dialog');
    await expect
      .poll(async () => {
        const box = await drawer.boundingBox();
        if (!box) return null;
        return Math.round(locale === 'ar' ? VIEWPORTS.mobile.width - box.x - box.width : box.x);
      })
      .toBe(12);
    await page.screenshot({ path: info.outputPath(`${locale}-drawer.png`) });
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  });
}
