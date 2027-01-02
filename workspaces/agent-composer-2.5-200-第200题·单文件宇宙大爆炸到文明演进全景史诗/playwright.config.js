import { defineConfig } from '@playwright/test';
import path from 'path';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  outputDir: path.join(process.cwd(), 'artifacts', 'playwright-test-results'),
  use: {
    baseURL: 'http://127.0.0.1:3457',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve -l 3457 .',
    url: 'http://127.0.0.1:3457',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});