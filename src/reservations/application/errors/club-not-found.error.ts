import { DomainError } from '../../../shared/domain/domain.error.js'

export class ClubNotFoundError extends DomainError {
  readonly code = 'CLUB_NOT_FOUND'

  constructor() {
    super('Club not found.')
  }
}
