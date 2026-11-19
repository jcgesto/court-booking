import { DomainError } from '../../../shared/domain/domain.error.js'

export class CancelledReservationCannotBeCompletedError extends DomainError {
  readonly code = 'CANCELLED_RESERVATION_CANNOT_BE_COMPLETED'

  constructor() {
    super("Cancelled reservation can't be completed.")
  }
}
