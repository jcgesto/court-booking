import { defineConfig } from 'vitest/config'
import { loadTestEnvironment } from './test/test-environment.js'

loadTestEnvironment()

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.int-spec.ts'],
    // Recreates the test database and applies the migrations, once per run.
    globalSetup: ['./test/integration/global-setup.ts'],
    // Every file shares one test database, so files run one at a time.
    fileParallelism: false,
  },
})
