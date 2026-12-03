import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Sport } from '../../domain/court/sport.enum.js'

export interface ListCourtsQueryResult {
  uuid: CourtUuid
  name: string
  sport: Sport
}

/** Port that defines the query for the club's courts, ordered by name. */
export abstract class ListCourtsQuery {
  abstract execute(): Promise<ListCourtsQueryResult[]>
}
