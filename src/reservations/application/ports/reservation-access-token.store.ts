import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

/** Port that defines how the secret tokens that let a customer manage their reservation are issued and checked. */
export abstract class ReservationAccessTokenStore {
  /**
   * Creates a new token for the reservation, replacing the one it had, stores only its hash and returns the token in clear.
   * @param reservationUuid the reservation the token gives access to.
   */
  abstract issue(reservationUuid: ReservationUuid): Promise<string>

  /**
   * Checks whether a token is the current one of the reservation.
   * @param token the token as the customer sent it.
   */
  abstract verify(
    reservationUuid: ReservationUuid,
    token: string,
  ): Promise<boolean>
}
