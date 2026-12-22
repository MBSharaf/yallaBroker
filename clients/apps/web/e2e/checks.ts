import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const setLocale = (page: Page, locale: string) =>
  page.addInitScript((value) => localStorage.setItem('yb-locale', value), locale);

/** No sideways scrolling and no accessibility violations. */
export async function expectSoundLayout(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  // Soft, so that one run lists the problems of every page. The test still fails.
  expect.soft(overflow, page.url()).toBe(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const summary = violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join(' ')}`);
  expect.soft(summary, page.url()).toEqual([]);
}
