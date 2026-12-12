import { DomainError } from '../../../shared/domain/domain.error.js'

export class NegativeAmountError extends DomainError {
  readonly code = 'NEGATIVE_AMOUNT'

  constructor() {
    super('Amount can\'t be negative.')
  }
}
