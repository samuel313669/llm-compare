// @ts-check
const path = require('path');
const { defineConfig } = require('@playwright/test');

const root = __dirname;
const watchPage = 'file:///' + path.join(root, 'index.html').replace(/\\/g, '/');

module.exports = defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: watchPage,
  },
});