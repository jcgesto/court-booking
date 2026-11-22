import { DomainError } from '../../../shared/domain/domain.error.js'
import { PaymentStatus } from './payment-status.enum.js'

export class PaymentNotRegisteredError extends DomainError {
  readonly code = 'PAYMENT_NOT_REGISTERED'

  constructor(status: PaymentStatus) {
    super(`Payment is ${status}, not ${PaymentStatus.REGISTERED}.`)
  }
}
