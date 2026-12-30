// @ts-check
const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4188',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npx --yes serve -l 4188 .',
    url: 'http://127.0.0.1:4188',
    reuseExistingServer: !process.env.CI,
    cwd: path.resolve(__dirname),
  },
});