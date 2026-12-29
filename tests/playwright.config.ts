import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

const repository = resolve(import.meta.dirname, '..');

export default defineConfig({
  testDir: './e2e',
  outputDir: '../test-results/e2e',
  testMatch: '**/*.spec.ts',
  timeout: 60_000,
  expect: { timeout: 8_000 },
  retries: 0,
  workers: 2,
  forbidOnly: true,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4173/LaundryLaunch/',
    acceptDownloads: true,
    reducedMotion: 'reduce',
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview --workspace @laundrylaunch/public-estimator -- --host 127.0.0.1 --port 4173 --strictPort',
    cwd: repository,
    url: 'http://127.0.0.1:4173/LaundryLaunch/',
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
