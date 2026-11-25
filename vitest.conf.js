const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    globals: true,
    isolate: true,
    browser: {
      enabled: true,
      screenshotFailures: false,
    }
  }
});
