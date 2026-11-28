import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../database/drizzle-transaction.manager.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import {
  ExpiredReservationsQuery,
  ExpiredReservationsQueryResult,
} from '../../application/ports/expired-reservations.query.js'

/** Adapter that implements ExpiredReservationsQuery with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleExpiredReservationsQuery implements ExpiredReservationsQuery {
  constructor(private readonly transactions: DrizzleTransactionManager) {}

  async execute(): Promise<ExpiredReservationsQueryResult[]> {
    const now = new Date()

    const reservations =
      await this.transactions.executor.query.reservation.findMany({
        where: {
          expiresAt: {
            lte: now,
          },
          status: ReservationStatus.PENDING,
        },
        with: {
          payment: true,
        },
      })

    return reservations.map((r) => ({
      checkoutId: r.payment.checkoutId,
      courtUuid: r.courtUuid,
      reservationUuid: r.uuid,
    }))
  }
}
