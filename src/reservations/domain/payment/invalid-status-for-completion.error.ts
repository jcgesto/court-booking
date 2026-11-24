import { DomainError } from '../../../shared/domain/domain.error.js'
import { PaymentStatus } from './payment-status.enum.js'

export class InvalidStatusForCompletionError extends DomainError {
  readonly code = 'INVALID_STATUS_FOR_COMPLETION'

  constructor(status: PaymentStatus) {
    super(`A payment in the status ${status} can't be completed.`)
  }
}
