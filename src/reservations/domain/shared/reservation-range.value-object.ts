import { ValueObject } from '../../../shared/domain/value-object.js'
import { InvalidReservationRangeError } from './invalid-reservation-range.error.js'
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

  getReservationSlots(): number {
    // TODO: to be implemented
    return 5
  }
}
