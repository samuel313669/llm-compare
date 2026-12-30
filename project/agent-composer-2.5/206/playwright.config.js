// @ts-check
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  use: {
    baseURL: 'http://127.0.0.1:5206',
    headless: true,
  },
  webServer: {
    command: 'python -B -m http.server 5206',
    url: 'http://127.0.0.1:5206',
    reuseExistingServer: true,
  },
});