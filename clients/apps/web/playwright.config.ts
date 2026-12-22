import { defineConfig } from '@playwright/test';
import { TEST_API } from '../../e2e/test-api';
import { VIEWPORTS } from './e2e/viewports';

const PORT = 4173;
const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  globalSetup: '../../e2e/test-api.ts',
  fullyParallel: true,
  // Four browsers use the whole processor of a 12-thread computer, and the API beside them then answers in seconds.
  workers: 2,
  retries: isCi ? 2 : 0,
  // On GitHub, a failed test also shows its error on the summary page of the run.
  reporter: isCi ? [['list'], ['github']] : 'list',
  // The first answers of a newly started API are slow: with the usual 5 seconds, a busy computer fails good tests.
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    locale: 'en-US',
    actionTimeout: 15_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  // The layout tests visit every width themselves, so only the work that people do on a phone runs a second time.
  projects: [
    { name: 'desktop' },
    { name: 'phone', testMatch: /(business|developer)\.spec\.ts/, grepInvert: /sound layout/, use: { viewport: VIEWPORTS.mobile, hasTouch: true } },
  ],
  webServer: {
    command: `npm run build -- --mode e2e && npm run preview -- --port ${PORT} --strictPort`,
    env: { API_URL: TEST_API },
    port: PORT,
    // It includes the build, which takes over half a minute on a busy computer.
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
