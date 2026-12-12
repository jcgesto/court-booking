import { ReservationRange } from './reservation-range.value-object.js'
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
      ['half an hour', '10:00', '10:30', 1],
      // Mixes hours and minutes, so it fails if only one of them is counted.
      ['an hour and a half', '10:00', '11:30', 3],
    ])(
      'should count the slots of a range lasting %s',
      (_case, start, end, slots) => {
        const range = getReservationRange({
          start,
          end,
        })

        expect(range.getReservationSlots()).toBe(slots)
      },
    )
  })
})
