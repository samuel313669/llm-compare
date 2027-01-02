// @ts-check
const path = require("path");
const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  retries: 0,
  webServer: {
    command: "npx --yes serve . -l 3456",
    url: "http://127.0.0.1:3456",
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: "http://127.0.0.1:3456",
  },
});