import { DomainError } from '../../../shared/domain/domain.error.js'

export class ReservationWithoutPaymentError extends DomainError {
  readonly code = 'RESERVATION_WITHOUT_PAYMENT'

  constructor() {
    super('The reservation has no payment.')
  }
}
