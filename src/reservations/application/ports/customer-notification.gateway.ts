import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export interface ReservationConfirmedMessage {
  customerName: string
  customerEmail: string
  courtUuid: CourtUuid
  courtName: string
  reservationUuid: ReservationUuid
  start: Temporal.PlainDateTime
  end: Temporal.PlainDateTime
  amountInCents: number
  paymentChannel: PaymentChannel
  cancellationDeadlineInHours: number
  accessToken: string
}

/** Port that defines the messages sent to the customer about their reservation. */
export abstract class CustomerNotificationGateway {
  /**
   * Tells the customer that their reservation is confirmed, with the link to manage it.
   * @param message the reservation's details and the access token the link carries.
   */
  abstract sendReservationConfirmed(
    message: ReservationConfirmedMessage,
  ): Promise<void>
}
