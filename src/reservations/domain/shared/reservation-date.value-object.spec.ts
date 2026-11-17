import { faker } from '@faker-js/faker'
import { ReservationDate } from './reservation-date.value-object.js'

const pad = (value: number): string => String(value).padStart(2, '0')

const randomDay = (): string => faker.date.future().toISOString().slice(0, 10)

const randomHour = (): number => faker.number.int({ min: 0, max: 23 })

const localDateTime = (day: string, hours: number, minutes: number): string =>
  `${day}T${pad(hours)}:${pad(minutes)}`

describe('ReservationDate', () => {
  describe('when creating a reservation date value object', () => {
    it.each([0, 30])(
      'should create a reservation date at minute %i',
      (minutes) => {
        const day = randomDay()
        const hours = randomHour()

        const reservationDate = ReservationDate.create(
          localDateTime(day, hours, minutes),
        )

        expect(reservationDate.value.toString()).toBe(
          `${day}T${pad(hours)}:${pad(minutes)}:00`,
        )
      },
    )

    it.each([
      ['is empty', ''],
      ['has a UTC designator', '2026-04-20T10:00Z'],
      ['has an offset', '2026-04-20T10:00+01:00'],
      ['has seconds', '2026-04-20T10:00:00'],
      ['has no time', '2026-04-20'],
      ['uses a space instead of T', '2026-04-20 10:00'],
      ['puts the day first', '20-04-2026T10:00'],
    ])('should reject a value that %s', (_case, value) => {
      expect(() => ReservationDate.create(value)).toThrow(
        'Reservation dates must use the format YYYY-MM-DDTHH:mm.',
      )
    })

    it.each([
      ['a day that does not exist', '2026-02-30T10:00'],
      ['a month that does not exist', '2026-13-01T10:00'],
      ['hour 24', '2026-04-20T24:00'],
    ])('should reject %s', (_case, value) => {
      expect(() => ReservationDate.create(value)).toThrow(
        'Reservation date does not exist.',
      )
    })

    it('should reject a time whose minutes are not 00 or 30', () => {
      const minutes = faker.helpers.arrayElement([
        ...Array.from({ length: 29 }, (_, i) => i + 1),
        ...Array.from({ length: 29 }, (_, i) => i + 31),
      ])

      expect(() =>
        ReservationDate.create(
          localDateTime(randomDay(), randomHour(), minutes),
        ),
      ).toThrow('Reservation times must be on the hour or half-hour.')
    })
  })
})
