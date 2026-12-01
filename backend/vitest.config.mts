import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Integration suites share the quiz schema. Their in-test concurrent requests still run together.
    fileParallelism: process.env.RUN_DB_TESTS !== '1',
  },
});
