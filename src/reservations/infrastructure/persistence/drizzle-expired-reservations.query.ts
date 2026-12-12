import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import {
  ExpiredReservationsQuery,
  ExpiredReservationsQueryResult,
} from '../../application/ports/expired-reservations.query.js'

/** Adapter that implements ExpiredReservationsQuery with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleExpiredReservationsQuery implements ExpiredReservationsQuery {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {}

  async execute(): Promise<ExpiredReservationsQueryResult[]> {
    const now = new Date()

    const payments =
      await this.drizzleTransactionManager.executor.query.payment.findMany({
        with: {
          reservation: true,
        },
        where: {
          reservation: {
            expiresAt: {
              lte: now,
            },
            status: ReservationStatus.PENDING,
          },
        },
      })

    return payments.map((p) => ({
      checkoutId: p.checkoutId,
      courtUuid: p.reservation.courtUuid,
      reservationUuid: p.reservation.uuid,
    }))
  }
}
