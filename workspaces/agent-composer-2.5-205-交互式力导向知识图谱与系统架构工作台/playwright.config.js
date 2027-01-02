// @ts-check
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  use: {
    baseURL: 'http://127.0.0.1:5205',
    headless: true,
  },
  webServer: {
    command: 'python -B -m http.server 5205',
    url: 'http://127.0.0.1:5205',
    reuseExistingServer: true,
  },
});