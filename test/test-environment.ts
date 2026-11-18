import { existsSync } from 'node:fs'
import { readRequiredProcessVariable } from '../src/database/database.config.js'

/**
 * Called by the Vitest configs of the suites that use the database. Loads .env
 * (without it, for example in CI, the variables must come from the environment)
 * and names the test database after the development one. Test workers inherit
 * these variables from the process that loads the config.
 */
export function loadTestEnvironment(): void {
  if (existsSync('.env')) {
    process.loadEnvFile()
  }

  process.env.POSTGRES_TEST_DB ??= `${readRequiredProcessVariable('POSTGRES_DB')}_test`
}
