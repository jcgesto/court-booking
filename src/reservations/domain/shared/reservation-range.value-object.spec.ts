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
      const start = getReservationDate({ day, time: '10:00' })
      const end = getReservationDate({ day, time: '11:30' })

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
          getReservationDate({ day, time: start }),
          getReservationDate({ day, time: end }),
        ),
      ).toThrow('Start time must be before end time.')
    })

    it('should reject a range that ends on a later date', () => {
      expect(() =>
        ReservationRange.create(
          getReservationDate({ day: '2026-04-20', time: '23:00' }),
          getReservationDate({ day: '2026-04-21', time: '00:30' }),
        ),
      ).toThrow('Reservation must start and end on the same date.')
    })
  })

  describe('when counting its slots', () => {
    // Placeholder until getReservationSlots is implemented: it returns 5 for any range.
    it('should return 5', () => {
      const range = getReservationRange({ start: '10:00', end: '11:00' })

      expect(range.getReservationSlots()).toBe(5)
    })
  })
})
