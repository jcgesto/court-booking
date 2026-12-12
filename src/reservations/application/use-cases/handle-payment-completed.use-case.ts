import { Injectable, Logger } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import { ReservationAccessTokenStore } from '../ports/reservation-access-token.store.js'
import {
  CustomerNotificationGateway,
  type ReservationConfirmedMessage,
} from '../ports/customer-notification.gateway.js'
import { GetClubSettingsQuery } from '../ports/get-club-settings.query.js'
import { CancellationRequester } from './cancellation-requester.enum.js'
import { Reservation } from '../../domain/reservation/reservation.entity.js'
import { Court } from '../../domain/court/court.entity.js'

@Injectable()
export class HandlePaymentCompletedUseCase {
  private readonly logger = new Logger(HandlePaymentCompletedUseCase.name)

  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly lockManager: LockManager,
    private readonly reservationAccessTokenStore: ReservationAccessTokenStore,
    private readonly customerNotificationGateway: CustomerNotificationGateway,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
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
    const { cancellationDeadlineInHours } = await this.getClubSettingsQuery.execute()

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

        const accessToken = await this.reservationAccessTokenStore.issue(reservationUuid)
        const reservation = court.findReservation(reservationUuid)

        return this.getConfirmationMessagePayload(
          court,
          reservation,
          accessToken,
          payment.amount,
          cancellationDeadlineInHours[CancellationRequester.CUSTOMER],
        )
      },
    )

    if (confirmation) {
      await this.sendConfirmation(confirmation)
    }
  }

  private async sendConfirmation(
    confirmation: ReservationConfirmedMessage,
  ): Promise<void> {
    try {
      await this.customerNotificationGateway.sendReservationConfirmed(
        confirmation,
      )
    } catch (error) {
      this.logger.error('The reservation confirmation could not be sent', {
        reservationUuid: confirmation.reservationUuid,
        error: error instanceof Error ? error.name : typeof error,
      })
    }
  }

  private getConfirmationMessagePayload(
    court: Court,
    reservation: Reservation,
    accessToken: string,
    paymentAmount: number,
    cancellationDeadlineInHours: number,
  ): ReservationConfirmedMessage {
    return {
      customerName: reservation.customer.fullName,
      customerEmail: reservation.customer.email.value,
      courtUuid: court.uuid,
      courtName: court.name,
      reservationUuid: reservation.uuid,
      start: reservation.startTime.value,
      end: reservation.endTime.value,
      amountInCents: paymentAmount,
      cancellationDeadlineInHours,
      accessToken,
    }
  }
}
