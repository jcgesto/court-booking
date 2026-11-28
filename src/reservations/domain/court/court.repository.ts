import { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import type { CourtUuid } from './court-uuid.type.js'
import type { Court } from './court.entity.js'

/** Port that defines the persistence operations of the Court aggregate. */
export abstract class CourtRepository {
  abstract findByUuid(uuid: CourtUuid): Promise<Court | null>
  abstract findByReservationUuid(uuid: ReservationUuid): Promise<Court | null>
  abstract existsByName(name: string): Promise<boolean>
  abstract save(court: Court): Promise<void>
  abstract delete(court: Court): Promise<void>
}
