import { defineConfig } from '@playwright/test';

const PORT = 4174;

/**
 * Runs the app in a phone-sized browser through react-native-web. It checks the screens and the
 * API calls. It does not replace a run on a real Android or iOS device.
 */
export default defineConfig({
  testDir: './e2e',
  globalSetup: '../../e2e/test-api.ts',
  // On GitHub, a failed test also shows its error on the summary page of the run.
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  // The first page waits for the bundler.
  timeout: 90_000,
  // The first answers of a newly started API are slow: with the usual 5 seconds, a busy computer fails good tests.
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    // A computer that tests has no microphone: Chrome plays a tone instead.
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    actionTimeout: 10_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx expo start --web --port ${PORT}`,
    // Same origin. The test forwards these calls to the API.
    env: { EXPO_PUBLIC_API_URL: '', BROWSER: 'none', CI: '1' },
    port: PORT,
    timeout: 120_000,
    reuseExistingServer: true,
  },
});
