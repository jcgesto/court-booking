import { DomainError } from '../../../shared/domain/domain.error.js'

export class InvalidSlotDurationError extends DomainError {
  readonly code = 'INVALID_SLOT_DURATION'

  constructor(readonly minutes: number) {
    super(`The slot duration must be 15, 30 or 60 minutes (got ${minutes}).`)
  }
}
