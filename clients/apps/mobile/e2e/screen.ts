import type { Locator, Page } from '@playwright/test';
import { expect } from '../../../e2e/test';

/** The screens under the open one stay in the page, closed to people with `inert`. */
export const onScreen = (page: Page, found: Locator) => found.and(page.locator(':not([inert], [inert] *)')).filter({ visible: true }).first();
export const button = (page: Page, name: string | RegExp) => onScreen(page, page.getByRole('button', { name, exact: typeof name === 'string' }));
export const tab = (page: Page, name: RegExp) => onScreen(page, page.getByRole('tab', { name }));

/**
 * Presses something that opens or closes a screen, and waits until its own screen is closed. A new screen comes a
 * moment after the press, and until then the next step would find the same words and buttons on the old one.
 */
export async function pressToLeave(target: Locator) {
  const pressed = await target.elementHandle();
  await target.click();
  await expect.poll(() => pressed?.evaluate((element) => !element.isConnected || element.closest('[inert]') !== null)).toBe(true);
}

export async function openTab(page: Page, name: RegExp) {
  await tab(page, name).click();
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
}

/** Opens a page that is behind the menu tab. */
export async function openMenu(page: Page, name: string) {
  await openTab(page, /Menu/);
  await button(page, name).click();
  await expect(onScreen(page, page.getByRole('heading', { name }))).toBeVisible();
}
