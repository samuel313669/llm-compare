// @ts-check
const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4358',
    headless: true,
  },
  webServer: {
    command: 'npx --yes serve . -p 4358',
    url: 'http://127.0.0.1:4358',
    reuseExistingServer: !process.env.CI,
    cwd: path.resolve(__dirname),
  },
});