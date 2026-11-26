import { DomainError } from '../../../shared/domain/domain.error.js'
import { PaymentStatus } from './payment-status.enum.js'

export class InvalidStatusForRefundConfirmationError extends DomainError {
  readonly code = 'INVALID_STATUS_FOR_REFUND_CONFIRMATION'

  constructor(status: PaymentStatus) {
    super(`A refund can't be confirmed for a payment in the status ${status}.`)
  }
}
