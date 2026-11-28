import { DomainError } from '../../../shared/domain/domain.error.js'

export class CanceledReservationCannotBeCompletedError extends DomainError {
  readonly code = 'CANCELED_RESERVATION_CANNOT_BE_COMPLETED'

  constructor() {
    super("Canceled reservation can't be completed.")
  }
}
