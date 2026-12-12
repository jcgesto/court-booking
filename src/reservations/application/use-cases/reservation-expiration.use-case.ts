import { Injectable, Logger } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'
import {
  ExpiredReservationsQuery,
  ExpiredReservationsQueryResult,
} from '../ports/expired-reservations.query.js'
import { CheckoutExpirationResult } from '../ports/checkout-expiration-result.enum.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'

@Injectable()
export class ReservationExpirationUseCase {
  private readonly logger = new Logger(ReservationExpirationUseCase.name)

  constructor(
    private readonly expiredReservationsQuery: ExpiredReservationsQuery,
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly paymentGateway: PaymentGateway,
    private readonly lockManager: LockManager,
  ) {}

  async execute(): Promise<void> {
    const expiredReservations = await this.expiredReservationsQuery.execute()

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
    expiredReservation: ExpiredReservationsQueryResult,
  ): Promise<void> {
    const {
      courtUuid,
      checkoutId,
      reservationUuid,
    } = expiredReservation

    if (checkoutId) {
      const expirationResult = await this.paymentGateway.expireCheckout(checkoutId)

      if (expirationResult === CheckoutExpirationResult.ALREADY_PAID) {
        return
      }
    }

    await this.lockManager.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      const payment = await this.paymentRepository.findByReservationUuid(reservationUuid)

      if (!payment) {
        throw new ReservationWithoutPaymentError()
      }

      court.expireReservation(reservationUuid)
      payment.expire()

      await this.courtRepository.save(court)
      await this.paymentRepository.save(payment)
    })
  }
}
