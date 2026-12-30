import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'url';
import path from 'path';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.test.js',
  use: {
    baseURL: 'http://127.0.0.1:5199',
    headless: true,
  },
  webServer: {
    command: 'npx serve . --listen 5199 --no-port-switching',
    cwd: rootDir,
    url: 'http://127.0.0.1:5199/index.html',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});