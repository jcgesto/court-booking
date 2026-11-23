import { Injectable } from '@nestjs/common'
import { DrizzleTransactionManager } from '../../../database/drizzle-transaction.manager.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import {
  GetExpiredReservationsPort,
  GetExpiredReservationsResult,
} from '../../application/ports/get-expired-reservations.port.js'

@Injectable()
export class DrizzleGetExpiredReservationsAdapter implements GetExpiredReservationsPort {
  constructor(private readonly transactions: DrizzleTransactionManager) {}

  async execute(): Promise<GetExpiredReservationsResult[]> {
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
