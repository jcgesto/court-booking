import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationOverlapError extends DomainError {
  readonly code = 'RESERVATION_OVERLAP'

  constructor() {
    super('Reservation overlaps with an existing reservation.')
  }
}
