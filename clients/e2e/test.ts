import { expect, test as base, type BrowserContext } from '@playwright/test';

type AllowErrors = (...expected: RegExp[]) => void;

function recordErrors(context: BrowserContext, errors: string[]) {
  context.on('weberror', (error) => errors.push(`${error.page()?.url()} ${error.error().message}`));
  context.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${message.page()?.url()} ${message.text()} ${message.location().url}`);
  });
}

/**
 * Fails a test that leaves an error in the console of any page, also of the pages it opens with
 * `browser.newContext()`. A test names the errors it causes on purpose with `allowConsoleErrors`.
 */
export const test = base.extend<{ allowConsoleErrors: AllowErrors }, { watched: { errors: string[]; contexts: BrowserContext[] } }>({
  watched: [
    async ({ browser }, use) => {
      const errors: string[] = [];
      const contexts: BrowserContext[] = [];
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        recordErrors(context, errors);
        contexts.push(context);
        return context;
      };
      await use({ errors, contexts });
    },
    { scope: 'worker', auto: true },
  ],
  allowConsoleErrors: [
    async ({ watched: { errors, contexts } }, use) => {
      const allowed: RegExp[] = [];
      const openBefore = contexts.length;
      await use((...expected) => void allowed.push(...expected));
      const unexpected = errors.splice(0).filter((error) => !allowed.some((pattern) => pattern.test(error)));
      // A page left open would go on working, and its errors would count against the next test.
      await Promise.all(contexts.splice(openBefore).map((context) => context.close()));
      expect(unexpected).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
