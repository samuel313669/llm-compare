import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  use: {
    baseURL: 'http://127.0.0.1:3458',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve -l 3458 .',
    url: 'http://127.0.0.1:3458',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});