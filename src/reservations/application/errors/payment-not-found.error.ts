import { DomainError } from '../../../shared/domain/domain.error.js'

export class PaymentNotFoundError extends DomainError {
  readonly code = 'PAYMENT_NOT_FOUND'

  constructor() {
    super('Payment not found.')
  }
}
