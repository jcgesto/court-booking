import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import type pg from 'pg'
import {
  type PostgresConnection,
  postgresConnection,
  readRequiredProcessVariable,
} from '../../src/shared/infrastructure/database/database.config.js'
import type { Database } from '../../src/shared/infrastructure/database/database.js'
import { relations } from '../../src/shared/infrastructure/database/relations.js'

/** The development database from .env, used only to create and drop the test one. */
export const adminConnection = (): PostgresConnection =>
  postgresConnection(readRequiredProcessVariable)

/**
 * A separate database next to the development one, so tests never touch its
 * data. Its name, POSTGRES_TEST_DB, is set by loadTestEnvironment().
 */
export const testConnection = (): PostgresConnection => ({
  ...adminConnection(),
  database: readRequiredProcessVariable('POSTGRES_TEST_DB'),
})

/** The application's database type plus the pool, so tests can close it. */
export type TestDatabase = Database & { $client: pg.Pool }

export const createTestDatabase = (): TestDatabase =>
  drizzle({
    connection: testConnection(),
    relations,
  })

/**
 * Empties every application table. It reads the table list from PostgreSQL, so
 * new tables are included without touching this, and leaves Drizzle's
 * migrations journal alone. CASCADE makes the foreign key order irrelevant.
 */
export const truncateAllTables = async (db: Database): Promise<void> => {
  const { rows } = await db.execute<{ name: string }>(sql`
    SELECT format('%I.%I', schemaname, tablename) AS name
    FROM pg_tables
    WHERE schemaname NOT IN ('pg_catalog', 'information_schema', 'drizzle')
  `)

  if (rows.length === 0) {
    return
  }

  const tables = rows.map(({ name }) => name).join(', ')
  await db.execute(sql.raw(`TRUNCATE ${tables} CASCADE`))
}

/**
 * Call at the top of an integration test file. It opens a connection pool for
 * the file, empties every table before each test, and closes the pool at the end.
 */
export const useTestDatabase = (): TestDatabase => {
  const db = createTestDatabase()

  beforeEach(async () => {
    await truncateAllTables(db)
  })

  afterAll(async () => {
    await db.$client.end()
  })

  return db
}
