import type { SlotDurationInMinutes } from '../../domain/shared/slot-duration.value-object.js'

/** The club's details that anyone can see: nothing secret goes here. */
export interface GetClubDetailsQueryResult {
  name: string
  /** A hex string, `#rrggbb`. */
  primaryColor: string
  timeZone: string
  currency: string
  slotDurationInMinutes: SlotDurationInMinutes
}

/** Port that defines the query for a club's public details. */
export abstract class GetClubDetailsQuery {
  /** Returns null when no club has that slug. */
  abstract execute(slug: string): Promise<GetClubDetailsQueryResult | null>
}
