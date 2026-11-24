import { DomainError } from './domain.error.js'

export class InvalidUuidError extends DomainError {
  readonly code = 'INVALID_UUID'

  constructor() {
    super('Invalid uuid.')
  }
}
