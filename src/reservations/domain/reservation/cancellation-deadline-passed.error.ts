import { DomainError } from '../../../shared/domain/domain.error.js'

export class CancellationDeadlinePassedError extends DomainError {
  readonly code = 'CANCELLATION_DEADLINE_PASSED'

  /**
   * Reports a cancellation requested after the deadline.
   * @param requestedAt the club's local time when the cancellation was requested.
   * @param deadline the club's local time until which the reservation could be canceled.
   */
  constructor(
    readonly requestedAt: Temporal.PlainDateTime,
    readonly deadline: Temporal.PlainDateTime,
    deadlineInHours: number,
  ) {
    super(
      `A reservation can't be canceled less than ${deadlineInHours} hours before it starts (deadline: ${deadline.toString()}, club's local time).`,
    )
  }
}
