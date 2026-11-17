import { faker } from '@faker-js/faker'
import { ReservationDate } from './reservation-date.value-object.js'

const dateAt = (hours: number, minutes: number, seconds = 0): Date => {
  const date = faker.date.future()
  date.setHours(hours, minutes, seconds, 0)
  return date
}

const randomHour = (): number => faker.number.int({ min: 0, max: 23 })

describe('ReservationDate', () => {
  describe('when creating a reservation date value object', () => {
    it.each([0, 30])(
      'should create a reservation date at minute %i',
      (minutes) => {
        const date = dateAt(randomHour(), minutes)

        const reservationDate = ReservationDate.create(date)

        expect(reservationDate.value).toEqual(date)
      },
    )

    it('should reject a date whose minutes are not 00 or 30', () => {
      const minutes = faker.helpers.arrayElement([
        ...Array.from({ length: 29 }, (_, i) => i + 1),
        ...Array.from({ length: 29 }, (_, i) => i + 31),
      ])

      expect(() =>
        ReservationDate.create(dateAt(randomHour(), minutes)),
      ).toThrow('Reservation times must be on the hour or half-hour.')
    })

    it('should reject a date whose seconds are not 00', () => {
      const seconds = faker.number.int({ min: 1, max: 59 })

      expect(() =>
        ReservationDate.create(dateAt(randomHour(), 0, seconds)),
      ).toThrow('Reservation times must be on the hour or half-hour.')
    })
  })
})
