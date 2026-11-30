import { DomainError } from '../../../shared/domain/domain.error.js'

export class InvalidDeadlineInHoursError extends DomainError {
  readonly code = 'INVALID_DEADLINE_IN_HOURS'

  constructor(readonly deadlineInHours: number) {
    super(
      `The cancellation deadline must be a whole number of hours, zero or more (got ${deadlineInHours}).`,
    )
  }
}
