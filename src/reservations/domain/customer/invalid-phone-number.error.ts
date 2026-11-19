import { DomainError } from '../../../shared/domain/domain.error.js'

export class InvalidPhoneNumberError extends DomainError {
  readonly code = 'INVALID_PHONE_NUMBER'

  constructor() {
    super('Invalid phone number format.')
  }
}
