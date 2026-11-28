import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export interface ExpiredReservationsQueryResult {
  reservationUuid: ReservationUuid
  courtUuid: CourtUuid
  checkoutId: string | null
}

/** Port that defines the query for the pending reservations whose hold has expired. */
export abstract class ExpiredReservationsQuery {
  abstract execute(): Promise<ExpiredReservationsQueryResult[]>
}
