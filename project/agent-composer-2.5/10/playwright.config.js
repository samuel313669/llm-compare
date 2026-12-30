// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:3456',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'npx --yes serve -l 3456 .',
    url: 'http://127.0.0.1:3456',
    reuseExistingServer: true,
  },
});