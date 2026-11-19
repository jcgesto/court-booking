import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationAlreadyCompletedError extends DomainError {
  readonly code = 'RESERVATION_ALREADY_COMPLETED'

  constructor() {
    super('Reservation is already completed.')
  }
}
