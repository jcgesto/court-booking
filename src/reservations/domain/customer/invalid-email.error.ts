import { DomainError } from '../../../shared/domain/domain.error.js'

export class InvalidEmailError extends DomainError {
  readonly code = 'INVALID_EMAIL'

  constructor() {
    super('Invalid email format.')
  }
}
