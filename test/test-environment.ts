import { existsSync } from 'node:fs'
import { readRequiredProcessVariable } from '../src/shared/infrastructure/database/database.config.js'

/**
 * Variables every test suite gets in its workers, through `env` in the three
 * Vitest configs, so no test has to set them. They win over .env. The values
 * are made up, never real keys: no test calls Stripe, which is always mocked
 * behind its port, but the Stripe adapter reads them when it is built.
 */
export const testEnvironmentVariables = {
  STRIPE_SECRET_KEY: 'sk_test_made_up',
  STRIPE_TAX_RATE_ID: 'txr_made_up',
  STRIPE_WEBHOOK_SECRET: 'whsec_made_up',
  STRIPE_CONNECTED_ACCOUNT_ID: 'acct_made_up',
  LOCAL_TIME_ZONE: 'Europe/Madrid',
  FRONTEND_BASE_URL: 'https://frontend.example',
} as const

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
