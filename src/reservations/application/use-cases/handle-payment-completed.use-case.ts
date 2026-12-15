import { Injectable } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'
import type { ReservationConfirmedMessage } from '../ports/customer-notification.gateway.js'
import { ReservationConfirmationService } from '../reservation-confirmation.service.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'

@Injectable()
export class HandlePaymentCompletedUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly lockManager: LockManager,
    private readonly reservationConfirmationService: ReservationConfirmationService,
  ) {}

  async execute(
    reservationUuid: ReservationUuid,
    gatewayPaymentId: string | null,
  ): Promise<void> {
    const court = await this.courtRepository.findByReservationUuid(reservationUuid)

    if (!court) {
      throw new CourtNotFoundError()
    }

    const { uuid: courtUuid } = court

    const confirmation = await this.lockManager.withLock(
      courtLockKey(courtUuid),
      async (): Promise<ReservationConfirmedMessage | null> => {
        const court = await this.courtRepository.findByUuid(courtUuid)

        if (!court) {
          throw new CourtNotFoundError()
        }

        const payment = await this.paymentRepository.findByReservationUuid(reservationUuid)

        if (!payment) {
          throw new ReservationWithoutPaymentError()
        }

        const activated = court.activateReservation(reservationUuid)
        await this.courtRepository.save(court)

        payment.complete(gatewayPaymentId)
        await this.paymentRepository.save(payment)

        if (!activated) {
          return null
        }

        return this.reservationConfirmationService.prepare(
          court,
          reservationUuid,
          payment,
        )
      },
    )

    if (confirmation) {
      await this.reservationConfirmationService.send(confirmation)
    }
  }
}
