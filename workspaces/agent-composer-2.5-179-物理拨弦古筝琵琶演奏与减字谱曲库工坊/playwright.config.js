// @ts-check
const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4179',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npx --yes serve . -p 4179',
    url: 'http://127.0.0.1:4179',
    reuseExistingServer: !process.env.CI,
    cwd: path.join(__dirname),
  },
});