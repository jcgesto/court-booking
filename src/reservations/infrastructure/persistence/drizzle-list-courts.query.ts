import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import {
  ListCourtsQuery,
  ListCourtsQueryResult,
} from '../../application/ports/list-courts.query.js'

/** Adapter that implements ListCourtsQuery with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleListCourtsQuery implements ListCourtsQuery {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {}

  async execute(): Promise<ListCourtsQueryResult[]> {
    return this.drizzleTransactionManager.executor.query.court.findMany({
      columns: {
        uuid: true,
        name: true,
        sport: true,
      },
      orderBy: {
        name: 'asc',
      },
    })
  }
}
