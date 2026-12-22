import { expect, test } from '../../../e2e/test';

/** The page behind a WhatsApp link, opened by someone without an account. */
test('a visitor without a session sees the shared project', async ({ page, allowConsoleErrors }) => {
  allowConsoleErrors(/401 .*auth\/me/);
  await page.route('**/api/v1/**', (route) => route.fulfill({ status: 401, contentType: 'application/problem+json', body: '{"status":401,"errorCode":"UNAUTHENTICATED"}' }));
  const sessionChecked = page.waitForEvent('requestfinished', (request) => request.url().endsWith('/auth/me'));
  await page.route('**/api/v1/public/projects/*', async (route) => {
    // The session check fails first, while the project is still loading.
    await sessionChecked;
    await route.fulfill({
      json: { name: 'Palm Crest East', developerName: 'Palm Homes', type: 1, city: 'Cairo', district: 'New Cairo', fromPrice: 6_000_000 },
    });
  });
  await page.goto('/p/01a29c10-d7f8-7c52-bf47-8d598b520934');
  await expect(page.getByRole('heading', { name: 'Palm Crest East' })).toBeVisible();
});
