const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:59201',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve . -p 59201',
    url: 'http://127.0.0.1:59201/index.html',
    reuseExistingServer: false,
    timeout: 120000,
  },
});