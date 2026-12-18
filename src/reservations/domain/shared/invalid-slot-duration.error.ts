import { DomainError } from '../../../shared/domain/domain.error.js'

export class InvalidSlotDurationError extends DomainError {
  readonly code = 'INVALID_SLOT_DURATION'

  constructor(readonly minutes: number) {
    super(`Invalid slot duration: ${minutes} minutes.`)
  }
}
