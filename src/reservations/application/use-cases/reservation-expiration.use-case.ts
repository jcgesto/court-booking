import { Injectable, Logger } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { PaymentGatewayPort } from '../ports/payment-gateway.port.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'
import {
  GetExpiredReservationsPort,
  GetExpiredReservationsResult,
} from '../ports/get-expired-reservations.port.js'
import { CheckoutExpirationResult } from '../ports/checkout-expiration-result.enum.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'

@Injectable()
export class ReservationExpirationUseCase {
  private readonly logger = new Logger(ReservationExpirationUseCase.name)

  constructor(
    private readonly getExpiredReservationsPort: GetExpiredReservationsPort,
    private readonly courtRepository: CourtRepository,
    private readonly paymentGatewayPort: PaymentGatewayPort,
    private readonly locks: LockManager,
  ) {}

  async execute(): Promise<void> {
    const expiredReservations = await this.getExpiredReservationsPort.execute()

    for (const expiredReservation of expiredReservations) {
      try {
        await this.expireReservation(expiredReservation)
      } catch (error) {
        this.logger.error('Error expiring reservation', {
          ...expiredReservation,
          error,
        })
      }
    }
  }

  private async expireReservation(
    expiredReservation: GetExpiredReservationsResult,
  ): Promise<void> {
    const { courtUuid, checkoutId, reservationUuid } = expiredReservation

    if (checkoutId) {
      const expirationResult =
        await this.paymentGatewayPort.expireCheckout(checkoutId)

      if (expirationResult === CheckoutExpirationResult.ALREADY_PAID) {
        return
      }
    }

    await this.locks.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      court.expireReservation(reservationUuid)
      await this.courtRepository.save(court)
    })
  }
}
