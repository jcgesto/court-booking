import { Injectable } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import { ReservationAccessTokenStore } from '../ports/reservation-access-token.store.js'

@Injectable()
export class HandlePaymentCompletedUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly locks: LockManager,
    private readonly reservationAccessTokenStore: ReservationAccessTokenStore,
  ) {}

  async execute(
    reservationUuid: ReservationUuid,
    gatewayPaymentId: string | null,
  ): Promise<void> {
    const court =
      await this.courtRepository.findByReservationUuid(reservationUuid)

    if (!court) {
      throw new CourtNotFoundError()
    }

    const { uuid: courtUuid } = court

    await this.locks.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      const payment =
        await this.paymentRepository.findByReservationUuid(reservationUuid)

      if (!payment) {
        throw new ReservationWithoutPaymentError()
      }

      court.activateReservation(reservationUuid)
      await this.courtRepository.save(court)

      payment.complete(gatewayPaymentId)
      await this.paymentRepository.save(payment)

      // TODO: send the token in the confirmation email, once emails exist.
      await this.reservationAccessTokenStore.issue(reservationUuid)
    })
  }
}
