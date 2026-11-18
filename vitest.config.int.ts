import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// Integration tests connect to PostgreSQL with the POSTGRES_* variables, like
// drizzle-kit. Without a .env file (for example in CI) they must come from the
// environment. Test workers inherit the variables from this process.
if (existsSync('.env')) {
  process.loadEnvFile()
}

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
