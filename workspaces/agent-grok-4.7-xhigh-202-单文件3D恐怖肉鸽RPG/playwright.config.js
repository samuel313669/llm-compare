import { defineConfig } from '@playwright/test';
import path from 'path';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  outputDir: path.join(process.cwd(), 'artifacts', 'playwright-test-results'),
  reporter: [['list'], ['html', { outputFolder: 'artifacts/playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:5222',
    headless: true,
    viewport: { width: 1440, height: 900 },
    screenshot: 'off',
    trace: 'off',
    launchOptions: {
      args: [
        '--ignore-gpu-blocklist',
        '--enable-webgl',
        '--use-gl=angle',
      ],
    },
  },
  webServer: {
    command: 'python -B -m http.server 5222',
    url: 'http://127.0.0.1:5222/index.html',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
