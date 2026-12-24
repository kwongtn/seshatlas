import { defineConfig, devices } from '@playwright/test';

// Each test starts its own server on a free port with its own data dir (fixtures.ts), so tests run
// fully in parallel. Global setup builds the web app once (skipped when E2E_SKIP_BUILD=1).
const webkit = process.env.E2E_WEBKIT === '1';
// Firefox is not part of the default run; MRE kernel parity (tests/mre-parity.spec.ts) is its one user: `E2E_FIREFOX=1 ... --project=firefox`.
const firefox = process.env.E2E_FIREFOX === '1';
// E2E_PG=1 (README "On PostgreSQL"): every server gets a PostgreSQL 19 database of its own (harness/pg.ts) and only these specs run;
// the others read the SQLite file or run seshatctl.
const pg = process.env.E2E_PG === '1';
const PG_SPECS = [
  'auth',
  'recording',
  'search',
  'revisions',
  'settings',
  'pg-smoke',
  // the purge, the entity transfer, the account and the exports: they run the same on both backends (probe of 2026-12-11: 16 tests, 30 s)
  'privacy-purge',
  'm3-purge',
  'et-transfer',
  'gaps-web',
  'mu5b-account',
  'mu1b-login',
  'privacy-exports',
];

export default defineConfig({
  testDir: './tests',
  ...(pg ? { testMatch: PG_SPECS.map((name) => `**/${name}.spec.ts`) } : {}),
  globalSetup: './harness/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  maxFailures: 10, // a broken run stops early (one went on for 9 hours); `--max-failures=0` runs everything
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
