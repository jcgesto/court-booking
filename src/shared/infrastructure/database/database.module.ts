import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DrizzleModule } from '@nestjs/drizzle'
import { drizzle } from 'drizzle-orm/node-postgres'
import { LockManager } from '../../application/lock.manager.js'
import { TransactionManager } from '../../application/transaction.manager.js'
import { postgresConnection } from './database.config.js'
import { DrizzleTransactionManager } from './drizzle-transaction.manager.js'
import { PostgresLockManager } from './postgres-lock.manager.js'
import { relations } from './relations.js'

// Global so every context gets the same DrizzleTransactionManager, and with it
// the same transaction store.
@Global()
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        drizzle,
        connection: postgresConnection((name) =>
          config.getOrThrow<string>(name)),
        relations,
      }),
    }),
  ],
  providers: [
    DrizzleTransactionManager,
    {
      provide: TransactionManager,
      useExisting: DrizzleTransactionManager,
    },
    {
      provide: LockManager,
      useClass: PostgresLockManager,
    },
  ],
  exports: [DrizzleTransactionManager, TransactionManager, LockManager],
})
export class DatabaseModule {}
