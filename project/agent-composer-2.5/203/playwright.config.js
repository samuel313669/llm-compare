// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4203',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve -l 4203 .',
    url: 'http://127.0.0.1:4203',
    reuseExistingServer: true,
  },
});