import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationNotFoundError extends DomainError {
  readonly code = 'RESERVATION_NOT_FOUND'

  constructor() {
    super('Reservation not found.')
  }
}
