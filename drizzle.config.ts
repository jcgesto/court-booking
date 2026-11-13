import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'
import {
  postgresConnection,
  readRequiredProcessVariable,
} from './src/database/database.config.js'

// drizzle-kit runs outside Nest, so it loads .env itself. Without a .env file
// (for example in CI) the variables must come from the environment.
if (existsSync('.env')) {
  process.loadEnvFile()
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema.ts',
  out: './drizzle',
  dbCredentials: {
    ...postgresConnection(readRequiredProcessVariable),
    ssl: false,
  },
})
