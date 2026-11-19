import { DomainError } from '../../../shared/domain/domain.error.js'

export class CourtNotFoundError extends DomainError {
  readonly code = 'COURT_NOT_FOUND'

  constructor() {
    super('Court not found.')
  }
}
