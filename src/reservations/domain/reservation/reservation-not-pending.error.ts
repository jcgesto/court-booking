import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationNotPendingError extends DomainError {
  readonly code = 'RESERVATION_NOT_PENDING'

  constructor() {
    super('Reservation is not pending.')
  }
}
