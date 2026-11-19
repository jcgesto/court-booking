import { DomainError } from '../../../shared/domain/domain.error.js'

/** The message says which rule the operating interval breaks. */
export class InvalidOperatingIntervalError extends DomainError {
  readonly code = 'INVALID_OPERATING_INTERVAL'
}
