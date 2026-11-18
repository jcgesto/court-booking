import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import {
  adminConnection,
  createTestDatabase,
  testConnection,
} from './test-database.js'

/**
 * Runs once before the integration suite: recreates the test database from
 * scratch and applies the Drizzle migrations, so every run starts from the
 * same schema and the migrations themselves are exercised.
 */
export default async function setup(): Promise<void> {
  const { database } = testConnection()

  const admin = new pg.Client(adminConnection())
  await admin.connect()
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`)
    await admin.query(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.end()
  }

  const db = createTestDatabase()
  try {
    await migrate(db, { migrationsFolder: './drizzle' })
  } finally {
    await db.$client.end()
  }
}
