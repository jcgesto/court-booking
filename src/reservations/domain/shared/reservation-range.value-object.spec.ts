import { ReservationRange } from './reservation-range.value-object.js'
import { SlotDuration } from './slot-duration.value-object.js'
import {
  getRandomDay,
  getReservationDate,
} from '../../testing/reservation-date.fixtures.js'
import { getReservationRange } from '../../testing/reservation-range.fixtures.js'

describe('ReservationRange', () => {
  describe('when creating a reservation range', () => {
    it('should keep its start and end', () => {
      const day = getRandomDay()
      const start = getReservationDate({
        day,
        time: '10:00',
      })
      const end = getReservationDate({
        day,
        time: '11:30',
      })

      const range = ReservationRange.create(start, end)

      expect(range.start).toBe(start)
      expect(range.end).toBe(end)
    })

    it.each([
      ['starts when it ends', '10:00', '10:00'],
      ['starts after it ends', '11:00', '10:00'],
    ])('should reject a range that %s', (_case, start, end) => {
      const day = getRandomDay()

      expect(() =>
        ReservationRange.create(
          getReservationDate({
            day,
            time: start,
          }),
          getReservationDate({
            day,
            time: end,
          }),
        )).toThrow('Start time must be before end time.')
    })

    it('should reject a range that ends on a later date', () => {
      expect(() =>
        ReservationRange.create(
          getReservationDate({
            day: '2026-04-20',
            time: '23:00',
          }),
          getReservationDate({
            day: '2026-04-21',
            time: '00:30',
          }),
        )).toThrow('Reservation must start and end on the same date.')
    })
  })

  describe('when counting its slots', () => {
    it.each([
      ['half an hour with 15 minutes', '10:00', '10:30', 15, 2],
      ['half an hour with 30 minutes', '10:00', '10:30', 30, 1],
      // Mixes hours and minutes, so it fails if only one of them is counted.
      ['an hour and a half with 30 minutes', '10:00', '11:30', 30, 3],
      ['an hour and a half with 15 minutes', '10:00', '11:30', 15, 6],
      ['an hour with 60 minutes', '10:00', '11:00', 60, 1],
    ])(
      'should count the slots of a range lasting %s',
      (_case, start, end, slotDuration, slots) => {
        const range = getReservationRange({
          start,
          end,
        })

        expect(range.getReservationSlots(SlotDuration.create(slotDuration))).toBe(slots)
      },
    )
  })
})
