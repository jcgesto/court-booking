import { DomainError } from '../../../shared/domain/domain.error.js'
import { PaymentStatus } from './payment-status.enum.js'

export class InvalidStatusForExpirationError extends DomainError {
  readonly code = 'INVALID_STATUS_FOR_EXPIRATION'

  constructor(status: PaymentStatus) {
    super(`A payment in the status ${status} can't be expired.`)
  }
}
