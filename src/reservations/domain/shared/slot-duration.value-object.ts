import { ValueObject } from '../../../shared/domain/value-object.js'
import { InvalidSlotDurationError } from './invalid-slot-duration.error.js'

const ALLOWED_SLOT_DURATIONS_IN_MINUTES = [15, 30, 60] as const

/** A slot duration the domain allows, in minutes. */
export type SlotDurationInMinutes = (typeof ALLOWED_SLOT_DURATIONS_IN_MINUTES)[number]

export class SlotDuration extends ValueObject {
  private constructor(readonly minutes: SlotDurationInMinutes) {
    super()
  }

  /** Creates a slot duration from a number of minutes, and throws InvalidSlotDurationError unless it is one of the allowed durations. */
  static create(minutes: number): SlotDuration {
    if (!this.isSlotDurationInMinutes(minutes)) {
      throw new InvalidSlotDurationError(minutes)
    }

    return new SlotDuration(minutes)
  }

  private static isSlotDurationInMinutes(minutes: number): minutes is SlotDurationInMinutes {
    return (ALLOWED_SLOT_DURATIONS_IN_MINUTES as readonly number[]).includes(minutes)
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
