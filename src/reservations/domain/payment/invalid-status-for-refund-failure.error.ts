import { DomainError } from '../../../shared/domain/domain.error.js'
import { PaymentStatus } from './payment-status.enum.js'

export class InvalidStatusForRefundFailureError extends DomainError {
  readonly code = 'INVALID_STATUS_FOR_REFUND_FAILURE'

  constructor(status: PaymentStatus) {
    super(`A refund can't fail for a payment in the status ${status}.`)
  }
}
