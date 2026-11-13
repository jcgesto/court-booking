import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { relations } from './relations.js'

// Type of the client injected with @InjectDrizzle().
export type Database = NodePgDatabase<typeof relations>
