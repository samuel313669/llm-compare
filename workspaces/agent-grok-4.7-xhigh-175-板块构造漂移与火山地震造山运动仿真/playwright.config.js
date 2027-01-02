// @ts-check
import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = 18751;

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.js/,
  timeout: 90000,
  fullyParallel: false,
  reporter: [['list']],
  outputDir: './.tmp/playwright-output',
  use: {
    baseURL: 'http://127.0.0.1:' + PORT,
    trace: 'off',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 960 },
  },
  webServer: {
    command: 'python -B -m http.server ' + PORT,
    url: 'http://127.0.0.1:' + PORT + '/index.html',
    reuseExistingServer: false,
    cwd: root,
    timeout: 30000,
  },
});
