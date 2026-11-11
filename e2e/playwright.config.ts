import { defineConfig, devices } from '@playwright/test';

// Each test starts its own server on a free port with its own data dir (fixtures.ts), so tests run
// fully in parallel. Global setup builds the web app once (skipped when E2E_SKIP_BUILD=1).
const webkit = process.env.E2E_WEBKIT === '1';
// Firefox is not part of the default run; MRE kernel parity (tests/mre-parity.spec.ts) is its one user: `E2E_FIREFOX=1 ... --project=firefox`.
const firefox = process.env.E2E_FIREFOX === '1';

export default defineConfig({
  testDir: './tests',
  globalSetup: './harness/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : '50%',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'en-GB',
    timezoneId: 'Asia/Kuala_Lumpur',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
    ...(webkit
      ? [
          {
            name: 'webkit',
            use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 900 } },
          },
        ]
      : []),
    ...(firefox
      ? [
          {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 900 } },
          },
        ]
      : []),
  ],
});
