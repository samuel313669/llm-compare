// @ts-check
import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: './tests',
  timeout: 120000,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npx --yes serve . -p 4175',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: !process.env.CI,
    cwd: root,
  },
});