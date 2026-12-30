import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  outputDir: './.tmp/playwright-results',
  use: {
    baseURL: 'http://127.0.0.1:3468',
    headless: true,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx --yes serve -l 3468 .',
    url: 'http://127.0.0.1:3468',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
