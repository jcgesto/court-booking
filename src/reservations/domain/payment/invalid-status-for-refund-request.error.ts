import { DomainError } from '../../../shared/domain/domain.error.js'
import { PaymentStatus } from './payment-status.enum.js'

export class InvalidStatusForRefundRequestError extends DomainError {
  readonly code = 'INVALID_STATUS_FOR_REFUND_REQUEST'

  constructor(status: PaymentStatus) {
    super(`A refund can't be requested for a payment in the status ${status}.`)
  }
}
