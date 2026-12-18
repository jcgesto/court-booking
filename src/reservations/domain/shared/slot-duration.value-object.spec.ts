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

  describe('when checking whether the slot duration allows a time', () => {
    it.each([
      [15, '10:00', true],
      [30, '10:00', true],
      [60, '10:00', true],
      [15, '10:15', true],
      [30, '10:15', false],
      [60, '10:15', false],
      [15, '10:30', true],
      [30, '10:30', true],
      [60, '10:30', false],
      [15, '10:45', true],
      [30, '10:45', false],
      [60, '10:45', false],
    ])(
      'should tell whether %i minutes allow %s: %s',
      (minutes, time, expected) => {
        expect(
          SlotDuration.create(minutes).allows(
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
