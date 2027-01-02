import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  outputDir: './.tmp/playwright-results',
  reporter: [['list'], ['html', { outputFolder: './.tmp/playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3467',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'python -B -m http.server 3467',
    url: 'http://127.0.0.1:3467',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
