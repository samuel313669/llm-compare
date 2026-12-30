import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/phase*.test.js'],
    exclude: ['**/*.e2e.test.js'],
  },
});