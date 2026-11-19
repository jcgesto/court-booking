import { InvalidReservationDateError } from './invalid-reservation-date.error.js'
import { ValueObject } from '../../../shared/domain/value-object.js'

/**
 * YYYY-MM-DDTHH:SS
 */
const RESERVATION_DATE_FORMAT_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

/**
 * Models the format of a reservation date, which is a date and time in the club's local time, with no time zone
 * YYYY-MM-DDTHH:SS
 */
export class ReservationDate extends ValueObject {
  private constructor(readonly value: Temporal.PlainDateTime) {
    super()
  }

  static create(value: string): ReservationDate {
    if (!RESERVATION_DATE_FORMAT_REGEX.test(value)) {
      throw new InvalidReservationDateError(
        'Reservation dates must use the format YYYY-MM-DDTHH:mm.',
      )
    }

    let dateTime: Temporal.PlainDateTime
    try {
      dateTime = Temporal.PlainDateTime.from(value)
    } catch (error) {
      if (error instanceof RangeError) {
        throw new InvalidReservationDateError(
          'Reservation date does not exist.',
          { cause: error },
        )
      }
      throw error
    }

    if (dateTime.minute !== 0 && dateTime.minute !== 30) {
      throw new InvalidReservationDateError(
        'Reservation times must be on the hour or half-hour.',
      )
    }

    return new ReservationDate(dateTime)
  }
}
