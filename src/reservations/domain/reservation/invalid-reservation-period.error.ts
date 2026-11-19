import { DomainError } from '../../../shared/domain/domain.error.js'

/** The message says which rule the reservation's start and end times break. */
export class InvalidReservationPeriodError extends DomainError {
  readonly code = 'INVALID_RESERVATION_PERIOD'
}
