import { DomainError } from '../../../shared/domain/domain.error.js'

export class NothingChargedToRefundError extends DomainError {
  readonly code = 'NOTHING_CHARGED_TO_REFUND'

  constructor() {
    super(`A payment with nothing charged has nothing to refund.`)
  }
}
