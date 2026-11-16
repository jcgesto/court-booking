import { VALID_TIME_REGEX } from '../shared/valid-time.regex.js'

export class CourtOperatingInterval {
  private constructor(
    public readonly start: string,
    public readonly end: string,
  ) {}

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
