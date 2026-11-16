import { CourtUuid } from './court-uuid.type.js'
import { Court } from './court.entity.js'

export interface CourtRepository {
  findByUuid(uuid: CourtUuid): Promise<Court | null>
  existsByName(name: string): Promise<boolean>
  save(court: Court): Promise<void>
  delete(court: Court): Promise<void>
}
