import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:5201',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve -l 5201 .',
    url: 'http://127.0.0.1:5201',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});