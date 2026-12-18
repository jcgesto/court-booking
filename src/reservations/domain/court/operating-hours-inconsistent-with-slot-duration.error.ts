import { DomainError } from '../../../shared/domain/domain.error.js'
import type { SlotDurationInMinutes } from '../shared/slot-duration.value-object.js'

export class OperatingHoursInconsistentWithSlotDurationError extends DomainError {
  readonly code = 'OPERATING_HOURS_INCONSISTENT_WITH_SLOT_DURATION'

  constructor(
    start: string,
    end: string,
    slotDurationInMinutes: SlotDurationInMinutes,
  ) {
    super(
      `Operating interval ${start}-${end} is not consistent with a slot duration of ${slotDurationInMinutes} minutes.`,
    )
  }
}
