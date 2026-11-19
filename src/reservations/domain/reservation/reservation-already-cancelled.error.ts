import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationAlreadyCancelledError extends DomainError {
  readonly code = 'RESERVATION_ALREADY_CANCELLED'

  constructor() {
    super('Reservation is already cancelled.')
  }
}
