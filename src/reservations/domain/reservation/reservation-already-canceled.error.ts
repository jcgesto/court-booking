import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationAlreadyCanceledError extends DomainError {
  readonly code = 'RESERVATION_ALREADY_CANCELED'

  constructor() {
    super('Reservation is already canceled.')
  }
}
