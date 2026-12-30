import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 180_000,
  outputDir: './.tmp/playwright-results',
  reporter: [['list'], ['json', { outputFile: './artifacts/logs/playwright-report.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:3479',
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npx --yes serve -l 3479 .',
    url: 'http://127.0.0.1:3479',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
