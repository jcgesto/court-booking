import { Injectable, Logger } from '@nestjs/common'
import { Court } from '../domain/court/court.entity.js'
import { Payment } from '../domain/payment/payment.entity.js'
import { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'
import {
  CustomerNotificationGateway,
  type ReservationConfirmedMessage,
} from './ports/customer-notification.gateway.js'
import { GetClubSettingsQuery } from './ports/get-club-settings.query.js'
import { ReservationAccessTokenStore } from './ports/reservation-access-token.store.js'
import { CancellationRequester } from './use-cases/cancellation-requester.enum.js'

/** Confirms a reservation to its customer: issues the access token to manage it and sends the confirmation email. */
@Injectable()
export class ReservationConfirmationService {
  private readonly logger = new Logger(ReservationConfirmationService.name)

  constructor(
    private readonly reservationAccessTokenStore: ReservationAccessTokenStore,
    private readonly customerNotificationGateway: CustomerNotificationGateway,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  /**
   * Issues the access token and builds the confirmation, without sending it. To be called inside the caller's lock.
   * @param court the court that holds the reservation.
   */
  async prepare(
    court: Court,
    reservationUuid: ReservationUuid,
    payment: Payment,
  ): Promise<ReservationConfirmedMessage> {
    const { cancellationDeadlineInHours } = await this.getClubSettingsQuery.execute()
    const accessToken = await this.reservationAccessTokenStore.issue(reservationUuid)
    const reservation = court.findReservation(reservationUuid)

    return {
      customerName: reservation.customer.fullName,
      customerEmail: reservation.customer.email.value,
      courtUuid: court.uuid,
      courtName: court.name,
      reservationUuid: reservation.uuid,
      start: reservation.startTime.value,
      end: reservation.endTime.value,
      amountInCents: payment.amount,
      paymentChannel: payment.channel,
      cancellationDeadlineInHours:
        cancellationDeadlineInHours[CancellationRequester.CUSTOMER],
      accessToken,
    }
  }

  /** Sends the confirmation. To be called outside the lock. A failure is logged and does not throw: the reservation stays confirmed. */
  async send(message: ReservationConfirmedMessage): Promise<void> {
    try {
      await this.customerNotificationGateway.sendReservationConfirmed(message)
    } catch (error) {
      this.logger.error('The reservation confirmation could not be sent', {
        reservationUuid: message.reservationUuid,
        error: error instanceof Error ? error.name : typeof error,
      })
    }
  }
}
