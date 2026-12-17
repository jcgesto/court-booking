import type { ReservationConfirmedMessage } from './reservation-confirmed-message.type.js'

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
