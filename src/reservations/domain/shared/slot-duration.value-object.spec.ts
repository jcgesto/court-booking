import { InvalidSlotDurationError } from './invalid-slot-duration.error.js'
import { SlotDuration } from './slot-duration.value-object.js'

describe('SlotDuration', () => {
  describe('when creating a slot duration', () => {
    it.each([15, 30, 60])('should keep %i minutes', (minutes) => {
      expect(SlotDuration.create(minutes).minutes).toBe(minutes)
    })

    it.each([0, -30, 30.5, 5, 10, 20, 45, 90, 120])(
      'should reject %s minutes',
      (minutes) => {
        expect(() => SlotDuration.create(minutes)).toThrow(
          new InvalidSlotDurationError(minutes),
        )
      },
    )
  })

  describe('when checking whether a time is consistent with the slot duration', () => {
    it.each([
      ['10:00', 15, true],
      ['10:00', 30, true],
      ['10:00', 60, true],
      ['10:15', 15, true],
      ['10:15', 30, false],
      ['10:15', 60, false],
      ['10:30', 15, true],
      ['10:30', 30, true],
      ['10:30', 60, false],
      ['10:45', 15, true],
      ['10:45', 30, false],
      ['10:45', 60, false],
    ])(
      'should tell whether %s is consistent with %i minutes: %s',
      (time, minutes, expected) => {
        expect(
          SlotDuration.create(minutes).isConsistentWith(
            Temporal.PlainTime.from(time),
          ),
        ).toBe(expected)
      },
    )
  })

  describe('when counting the slots of a range', () => {
    it.each([
      ['10:00', '10:15', 15, 1],
      ['10:00', '11:30', 15, 6],
      ['10:00', '11:30', 30, 3],
      ['10:00', '12:00', 60, 2],
    ])(
      'should count the slots between %s and %s with %i minutes: %i',
      (start, end, minutes, expected) => {
        expect(
          SlotDuration.create(minutes).countSlotsBetween(
            Temporal.PlainTime.from(start),
            Temporal.PlainTime.from(end),
          ),
        ).toBe(expected)
      },
    )
  })
})
