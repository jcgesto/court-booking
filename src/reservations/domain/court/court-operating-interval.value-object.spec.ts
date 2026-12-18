import { faker } from '@faker-js/faker'
import { CourtOperatingInterval } from './court-operating-interval.value-object.js'
import { Weekday } from './week-day.enum.js'

const time = (hours: number, minutes: 0 | 30): string =>
  `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`

const randomMinutes = (): 0 | 30 => faker.helpers.arrayElement([0, 30])

const randomWeekday = (): Weekday => faker.helpers.enumValue(Weekday)

describe('CourtOperatingInterval', () => {
  describe('when creating a court operating interval value object', () => {
    it('should create an interval with any minute', () => {
      const weekDay = randomWeekday()
      const start = '09:15:00'
      const end = '21:45:00'

      const interval = CourtOperatingInterval.create(weekDay, start, end)

      expect(interval.start).toBe(start)
      expect(interval.end).toBe(end)
    })

    it('should create an interval on the hour or half-hour', () => {
      const weekDay = randomWeekday()
      const startHour = faker.number.int({
        min: 0,
        max: 22,
      })
      const endHour = faker.number.int({
        min: startHour + 1,
        max: 23,
      })
      const start = time(startHour, randomMinutes())
      const end = time(endHour, randomMinutes())

      const interval = CourtOperatingInterval.create(weekDay, start, end)

      expect(interval.weekDay).toBe(weekDay)
      expect(interval.start).toBe(start)
      expect(interval.end).toBe(end)
    })

    it('should create an interval that lasts half an hour', () => {
      const hour = faker.number.int({
        min: 0,
        max: 23,
      })

      const interval = CourtOperatingInterval.create(
        randomWeekday(),
        time(hour, 0),
        time(hour, 30),
      )

      expect(interval.start).toBe(time(hour, 0))
      expect(interval.end).toBe(time(hour, 30))
    })

    it.each([
      ['minutes above 59', '09:60:00'],
      ['seconds that are not 00', '09:00:30'],
      ['an hour above 23', '24:00:00'],
      ['a single-digit hour', '9:00:00'],
      ['no seconds', '09:00'],
      ['text that is not a time', 'nine'],
    ])('should reject a start time with %s', (_case, start) => {
      expect(() =>
        CourtOperatingInterval.create(randomWeekday(), start, '23:00:00')).toThrow(`Invalid operating hours format: ${start}-23:00:00.`)
    })

    it.each([
      ['minutes above 59', '21:60:00'],
      ['seconds that are not 00', '21:00:15'],
      ['an hour above 23', '24:00:00'],
    ])('should reject an end time with %s', (_case, end) => {
      expect(() =>
        CourtOperatingInterval.create(randomWeekday(), '08:00:00', end)).toThrow(`Invalid operating hours format: 08:00:00-${end}.`)
    })

    it('should reject an interval whose start equals its end', () => {
      const instant = time(
        faker.number.int({
          min: 0,
          max: 23,
        }),
        randomMinutes(),
      )

      expect(() =>
        CourtOperatingInterval.create(randomWeekday(), instant, instant)).toThrow('Operating hours start time must be before end time.')
    })

    it('should reject an interval whose start is after its end', () => {
      const endHour = faker.number.int({
        min: 0,
        max: 22,
      })
      const startHour = faker.number.int({
        min: endHour + 1,
        max: 23,
      })

      expect(() =>
        CourtOperatingInterval.create(
          randomWeekday(),
          time(startHour, randomMinutes()),
          time(endHour, randomMinutes()),
        )).toThrow('Operating hours start time must be before end time.')
    })
  })
})
