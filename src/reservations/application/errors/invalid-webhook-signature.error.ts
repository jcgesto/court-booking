import { DomainError } from '../../../shared/domain/domain.error.js'

export class InvalidWebhookSignatureError extends DomainError {
  readonly code = 'INVALID_WEBHOOK_SIGNATURE'

  constructor() {
    super('Invalid webhook signature.')
  }
}
