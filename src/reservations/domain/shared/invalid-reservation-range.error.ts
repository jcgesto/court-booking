import { DomainError } from '../../../shared/domain/domain.error.js'

/** The message says which rule the reservation range breaks. */
export class InvalidReservationRangeError extends DomainError {
  readonly code = 'INVALID_RESERVATION_RANGE'
}
