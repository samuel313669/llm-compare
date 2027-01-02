// @ts-check
const { defineConfig } = require('@playwright/test');
const path = require('path');

const PORT = 18741;

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60000,
  fullyParallel: false,
  reporter: [['list']],
  outputDir: './.tmp/playwright-output',
  use: {
    baseURL: 'http://127.0.0.1:' + PORT,
    trace: 'off',
    screenshot: 'off',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'python -B -m http.server ' + PORT,
    url: 'http://127.0.0.1:' + PORT + '/index.html',
    reuseExistingServer: false,
    cwd: path.join(__dirname),
    timeout: 30000,
  },
});
