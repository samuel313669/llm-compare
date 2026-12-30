// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:4195',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve -l 4195 .',
    url: 'http://127.0.0.1:4195',
    reuseExistingServer: false,
  },
});