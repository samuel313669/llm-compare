// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4321',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve -l 4321 .',
    url: 'http://127.0.0.1:4321',
    reuseExistingServer: false,
  },
});