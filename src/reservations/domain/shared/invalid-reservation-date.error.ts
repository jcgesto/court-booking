import { DomainError } from '../../../shared/domain/domain.error.js'

/** The message says which rule the reservation date breaks. */
export class InvalidReservationDateError extends DomainError {
  readonly code = 'INVALID_RESERVATION_DATE'
}
