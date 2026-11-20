import { ValueObject } from '../../../shared/domain/value-object.js'
import { InvalidReservationRangeError } from './invalid-reservation-range.error.js'
import { ReservationDate } from './reservation-date.value-object.js'

export const SLOT_DURATION_IN_MINUTES = 30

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
   * Number of slots between start and end. Always a whole number: ReservationDate only accepts
   * times on the hour or half-hour, so every range lasts a multiple of the slot duration.
   */
  getReservationSlots(): number {
    const { minutes } = this.start.value.until(this.end.value, {
      largestUnit: 'minutes',
    })

    return minutes / SLOT_DURATION_IN_MINUTES
  }
}
