import { DomainError } from '../../../shared/domain/domain.error.js'

export class NonPositiveCostPerSlotError extends DomainError {
  readonly code = 'NON_POSITIVE_COST_PER_SLOT'

  constructor() {
    super('Cost per slot must be greater than zero')
  }
}
