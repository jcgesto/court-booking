import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export interface ListCourtReservationsQueryInput {
  uuid: CourtUuid
  day: Temporal.PlainDate
}

export interface ListCourtReservationsQueryResult {
  uuid: ReservationUuid
  startTime: Temporal.PlainDateTime
  endTime: Temporal.PlainDateTime
}

/** Port that defines the query for listing the reservations of a court. */
export abstract class ListCourtReservationsQuery {
  abstract execute(
    input: ListCourtReservationsQueryInput,
  ): Promise<ListCourtReservationsQueryResult[]>
}
