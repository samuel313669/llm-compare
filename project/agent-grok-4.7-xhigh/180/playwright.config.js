// @ts-check
const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 120000,
  fullyParallel: false,
  workers: 1,
  outputDir: './.tmp/test-results',
  reporter: [['list'], ['html', { outputFolder: './.tmp/playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4191',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: 'python -B -m http.server 4191',
    url: 'http://127.0.0.1:4191',
    reuseExistingServer: !process.env.CI,
    cwd: path.join(__dirname),
  },
});
