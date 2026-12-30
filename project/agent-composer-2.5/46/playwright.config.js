// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:38473',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve . -p 38473',
    url: 'http://127.0.0.1:38473/index.html',
    reuseExistingServer: false,
  },
});