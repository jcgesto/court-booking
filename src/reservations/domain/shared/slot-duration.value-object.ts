import { ValueObject } from '../../../shared/domain/value-object.js'
import { InvalidSlotDurationError } from './invalid-slot-duration.error.js'

const ALLOWED_SLOT_DURATIONS_IN_MINUTES = [15, 30, 60]

export class SlotDuration extends ValueObject {
  private constructor(readonly minutes: number) {
    super()
  }

  static create(minutes: number): SlotDuration {
    if (!ALLOWED_SLOT_DURATIONS_IN_MINUTES.includes(minutes)) {
      throw new InvalidSlotDurationError(minutes)
    }

    return new SlotDuration(minutes)
  }

  /** Whether the time's minute is a multiple of the slot duration, counted from each hour. */
  isConsistentWith(time: Temporal.PlainTime): boolean {
    return time.minute % this.minutes === 0
  }

  /**
   * Number of slots between start and end. A whole number only when both times are consistent
   * with the slot duration and start is before end: callers check that first.
   */
  countSlotsBetween(start: Temporal.PlainTime, end: Temporal.PlainTime): number {
    const { minutes } = start.until(end, { largestUnit: 'minutes' })

    return minutes / this.minutes
  }
}
