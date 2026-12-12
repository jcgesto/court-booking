import { Injectable } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { LockManager } from '../../application/lock.manager.js'
import { DrizzleTransactionManager } from './drizzle-transaction.manager.js'

/**
 * Adapter that implements LockManager with PostgreSQL transaction-level advisory locks. The key is hashed to the 64-bit
 * integer the lock needs: two keys with the same hash only make one wait for
 * the other without need, they never let both in.
 */
@Injectable()
export class PostgresLockManager extends LockManager {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {
    super()
  }

  withLock<T>(key: string, work: () => Promise<T>): Promise<T> {
    return this.drizzleTransactionManager.run(async () => {
      // Released on commit or rollback, never by hand.
      await this.drizzleTransactionManager.executor.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}::text, 0))`,
      )
      return work()
    })
  }
}
