import { DomainError } from '../../../shared/domain/domain.error.js'
import type { SlotDurationInMinutes } from '../shared/slot-duration.value-object.js'

export class ReservationTimesInconsistentWithSlotDurationError extends DomainError {
  readonly code = 'RESERVATION_TIMES_INCONSISTENT_WITH_SLOT_DURATION'

  constructor(
    readonly start: Temporal.PlainDateTime,
    readonly end: Temporal.PlainDateTime,
    readonly slotDurationInMinutes: SlotDurationInMinutes,
  ) {
    super(
      `Reservation from ${start.toString()} to ${end.toString()} is not consistent with a slot duration of ${slotDurationInMinutes} minutes.`,
    )
  }
}
