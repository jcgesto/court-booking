import { ValueObject } from '../../../shared/domain/value-object.js'
import { VALID_TIME_REGEX } from '../shared/valid-time.regex.js'

export class CourtOperatingInterval extends ValueObject {
  private constructor(
    public readonly start: string,
    public readonly end: string,
  ) {
    super()
  }

  static create(start: string, end: string): CourtOperatingInterval {
    if (!VALID_TIME_REGEX.test(start) || !VALID_TIME_REGEX.test(end)) {
      throw new Error('Operating hours must be on the hour or half-hour.')
    }

    if (start >= end) {
      throw new Error('Operating hours start time must be before end time.')
    }

    return new CourtOperatingInterval(start, end)
  }
}
