import { ValueObject } from '../../../shared/domain/value-object.js'
import { VALID_TIME_REGEX } from './valid-time.regex.js'

export class ReservationDate extends ValueObject {
  private constructor(readonly value: Date) {
    super()
  }

  static create(date: Date): ReservationDate {
    if (!VALID_TIME_REGEX.test(date.toLocaleTimeString())) {
      throw new Error('Reservation times must be on the hour or half-hour.')
    }

    return new ReservationDate(date)
  }
}
