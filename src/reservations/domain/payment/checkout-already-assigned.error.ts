import { DomainError } from '../../../shared/domain/domain.error.js'

export class CheckoutAlreadyAssignedError extends DomainError {
  readonly code = 'CHECKOUT_ALREADY_ASSIGNED'

  constructor() {
    super('Payment already has a checkout.')
  }
}
