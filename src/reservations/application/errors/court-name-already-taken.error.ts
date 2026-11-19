import { DomainError } from '../../../shared/domain/domain.error.js'

export class CourtNameAlreadyTakenError extends DomainError {
  readonly code = 'COURT_NAME_ALREADY_TAKEN'

  constructor() {
    super('Court name is already taken.')
  }
}
