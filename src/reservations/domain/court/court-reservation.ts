import { Reservation } from '../reservation/reservation.entity.js'

/** A reservation just made on a court, with the amount to be paid for it. */
export interface CourtReservation {
  readonly reservation: Reservation
  readonly amount: number
}
