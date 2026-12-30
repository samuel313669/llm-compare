import { defineConfig } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const tmp = path.join(root, '.tmp');

process.env.TMP = tmp;
process.env.TEMP = tmp;
process.env.TMPDIR = tmp;

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  outputDir: path.join(root, 'artifacts', 'playwright-test-results'),
  reporter: [['list'], ['html', { outputFolder: 'artifacts/playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:7213',
    headless: true,
    viewport: { width: 1440, height: 900 },
    screenshot: 'off',
    trace: 'off',
  },
  webServer: {
    command: 'python -B -m http.server 7213',
    url: 'http://127.0.0.1:7213/index.html',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
