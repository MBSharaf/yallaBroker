import { defineConfig } from '@playwright/test';

/** `npm run test:load -w @yallabroker/web`: k6 against the real API, on a new SQL Server filled with large tables. */
export default defineConfig({
  testDir: './load',
  globalSetup: '../../e2e/test-api.ts',
  workers: 1,
  reporter: 'list',
  timeout: 10 * 60_000,
});
