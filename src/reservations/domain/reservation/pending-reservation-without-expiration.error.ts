import { DomainError } from '../../../shared/domain/domain.error.js'

export class PendingReservationWithoutExpirationError extends DomainError {
  readonly code = 'PENDING_RESERVATION_WITHOUT_EXPIRATION'

  constructor() {
    super('A pending reservation must have an expiration date.')
  }
}
