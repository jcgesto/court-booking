import { ValueObject } from '../../../shared/domain/value-object.js'
import { InvalidReservationRangeError } from './invalid-reservation-range.error.js'
import { SlotDuration } from './slot-duration.value-object.js'
import { ReservationDate } from './reservation-date.value-object.js'

export class ReservationRange extends ValueObject {
  private constructor(
    readonly start: ReservationDate,
    readonly end: ReservationDate,
  ) {
    super()
  }

  static create(
    start: ReservationDate,
    end: ReservationDate,
  ): ReservationRange {
    if (Temporal.PlainDateTime.compare(start.value, end.value) >= 0) {
      throw new InvalidReservationRangeError(
        'Start time must be before end time.',
      )
    }

    if (!start.value.toPlainDate().equals(end.value.toPlainDate())) {
      throw new InvalidReservationRangeError(
        'Reservation must start and end on the same date.',
      )
    }

    return new ReservationRange(start, end)
  }

  /**
   * Number of slots between start and end. A whole number only when both times are consistent
   * with the slot duration, which Court.reserveCourt checks.
   */
  getReservationSlots(slotDuration: SlotDuration): number {
    return slotDuration.countSlotsBetween(
      this.start.value.toPlainTime(),
      this.end.value.toPlainTime(),
    )
  }
}
