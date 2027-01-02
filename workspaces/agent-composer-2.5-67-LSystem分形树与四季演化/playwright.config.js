// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:9843',
    headless: true,
  },
  webServer: {
    command: 'npm run serve',
    url: 'http://127.0.0.1:9843',
    reuseExistingServer: false,
    timeout: 120000,
  },
});