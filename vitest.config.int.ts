import { defineConfig } from 'vitest/config'
import { sharedTestOptions } from './test/shared-test-options.js'
import { readRequiredProcessVariable } from './src/shared/infrastructure/database/database.config.js'
import {
  loadTestEnvironment,
  testEnvironmentVariables,
} from './test/test-environment.js'

loadTestEnvironment()

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    ...sharedTestOptions,
    globals: true,
    root: './',
    include: ['src/**/*.int-spec.ts'],
    // Recreates the test database and applies the migrations, once per run.
    globalSetup: ['./test/integration/global-setup.ts'],
    // Use case tests compile their modules with the real DatabaseModule, which
    // reads POSTGRES_DB, so in the workers it points at the test database.
    // Variables already in the environment win over .env.
    env: {
      ...testEnvironmentVariables,
      POSTGRES_DB: readRequiredProcessVariable('POSTGRES_TEST_DB'),
    },
    // Every file shares one test database, so files run one at a time.
    fileParallelism: false,
  },
})
