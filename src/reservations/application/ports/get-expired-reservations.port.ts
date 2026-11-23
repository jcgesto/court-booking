import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export interface GetExpiredReservationsResult {
  reservationUuid: ReservationUuid
  courtUuid: CourtUuid
  checkoutId: string | null
}

export abstract class GetExpiredReservationsPort {
  abstract execute(): Promise<GetExpiredReservationsResult[]>
}
