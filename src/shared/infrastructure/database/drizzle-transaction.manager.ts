import { Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { sql } from 'drizzle-orm'
import { AsyncLocalStorage } from 'node:async_hooks'
import { TransactionManager } from '../../application/transaction.manager.js'
import type { Database } from './database.js'

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Where a repository runs its queries: the transaction in progress or the pool. */
export type Executor = Database | Transaction

/**
 * Adapter that implements TransactionManager with Drizzle. It keeps the transaction in progress in an AsyncLocalStorage, so every
 * repository called inside `run` uses it. The store is per process and per
 * call chain: a transaction is one PostgreSQL connection, which never leaves
 * the instance that opened it.
 */
@Injectable()
export class DrizzleTransactionManager extends TransactionManager {
  private readonly storage = new AsyncLocalStorage<Transaction>()

  constructor(@InjectDrizzle() private readonly database: Database) {
    super()
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    if (this.storage.getStore()) {
      return work()
    }

    return this.database.transaction(async (tx) => {
      // Provisional value: the final one and its domain error are pending
      // (see "Pending decisions" in docs/architecture.md).
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`)
      return this.storage.run(tx, work)
    })
  }

  /** The transaction in progress or, outside one, the pool. */
  get executor(): Executor {
    return this.storage.getStore() ?? this.database
  }
}
