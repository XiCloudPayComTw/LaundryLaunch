import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.ts';

// Linux WebKit with touch/viewport emulation, not an iOS device or a LINE webview.
export default defineConfig({
  ...base,
  testMatch: '**/mobile-interactions.spec.ts',
  grep: /@mobile-core/u,
  outputDir: '../test-results/webkit',
  use: { ...base.use, ...devices['iPhone 13'], browserName: 'webkit' },
});
