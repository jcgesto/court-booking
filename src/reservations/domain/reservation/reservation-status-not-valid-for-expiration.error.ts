import { DomainError } from '../../../shared/domain/domain.error.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'

export class ReservationStatusNotValidForExpirationError extends DomainError {
  readonly code = 'RESERVATION_STATUS_NOT_VALID_FOR_EXPIRATION'

  constructor(status: ReservationStatus) {
    super(`A reservation in the status ${status} can't be expired.`)
  }
}
