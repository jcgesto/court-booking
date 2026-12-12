import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationOutsideOperatingHoursError extends DomainError {
  readonly code = 'RESERVATION_OUTSIDE_OPERATING_HOURS'

  constructor() {
    super('Reservation is outside the court\'s operating hours.')
  }
}
