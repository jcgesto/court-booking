import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import {
  ListCourtReservationsQuery,
  ListCourtReservationsQueryInput,
  ListCourtReservationsQueryResult,
} from '../../application/ports/list-court-reservations.query.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'

/** Adapter that implements ListCourtReservationsQuery with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleListCourtReservationsQuery implements ListCourtReservationsQuery {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {}

  async execute(
    input: ListCourtReservationsQueryInput,
  ): Promise<ListCourtReservationsQueryResult[]> {
    const reservations =
      await this.drizzleTransactionManager.executor.query.reservation.findMany({
        columns: {
          uuid: true,
          startTime: true,
          endTime: true,
        },
        where: {
          courtUuid: input.uuid,
          status: {
            OR: [
              ReservationStatus.PENDING,
              ReservationStatus.ACTIVE,
              ReservationStatus.COMPLETED,
            ],
          },
          startTime: {
            lt: input.day.add({ days: 1 }).toPlainDateTime().toString(),
          },
          endTime: { gt: input.day.toPlainDateTime().toString() },
        },
        orderBy: {
          startTime: 'asc',
        },
      })

    return reservations.map((r) => ({
      uuid: r.uuid,
      startTime: Temporal.PlainDateTime.from(r.startTime),
      endTime: Temporal.PlainDateTime.from(r.endTime),
    }))
  }
}
