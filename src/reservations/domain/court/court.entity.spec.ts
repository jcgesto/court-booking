import { ReservationOverlapError } from './reservation-overlap.error.js'
import { ReservationOutsideOperatingHoursError } from './reservation-outside-operating-hours.error.js'
import { OverlappingOperatingIntervalsError } from './overlapping-operating-intervals.error.js'
import { faker } from '@faker-js/faker'
import { Court } from './court.entity.js'
import { CourtUuid } from './court-uuid.type.js'
import { Sport } from './sport.enum.js'
import { Weekday } from './week-day.enum.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { getCourt, getOperatingInterval } from '../../testing/court.fixtures.js'
import { getReservation } from '../../testing/reservation.fixtures.js'

// Fixed dates so the weekday is known.
const MONDAY = '2026-11-16'
const NEXT_MONDAY = '2026-11-23'
const TUESDAY = '2026-11-17'

describe('Court', () => {
  describe('when creating a court', () => {
    it('should create a court with no reservations', () => {
      const name = faker.location.street()
      const sport = faker.helpers.enumValue(Sport)
      const operatingIntervals = [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ]

      const court = Court.create(name, sport, operatingIntervals)

      expect(court.uuid).toBeDefined()
      expect(court.name).toBe(name)
      expect(court.sport).toBe(sport)
      expect(court.operatingIntervals).toEqual(operatingIntervals)
      expect(court.activeAndPendingReservations).toEqual([])
    })

    it('should generate a different uuid for each court', () => {
      const create = (): Court =>
        getCourt({
          operatingIntervals: [
            getOperatingInterval({
              weekDay: Weekday.MONDAY,
              start: '09:00',
              end: '21:00',
            }),
          ],
        })

      expect(create().uuid).not.toBe(create().uuid)
    })

    it.each([
      ['overlap partially', ['09:00', '14:00'], ['13:00', '20:00']],
      ['are one inside the other', ['09:00', '21:00'], ['12:00', '14:00']],
    ])(
      'should reject intervals on the same weekday that %s',
      (_case, [start1, end1], [start2, end2]) => {
        expect(() =>
          getCourt({
            operatingIntervals: [
              getOperatingInterval({
                weekDay: Weekday.MONDAY,
                start: start1,
                end: end1,
              }),
              getOperatingInterval({
                weekDay: Weekday.MONDAY,
                start: start2,
                end: end2,
              }),
            ],
          }),
        ).toThrow(OverlappingOperatingIntervalsError)
      },
    )

    it('should accept intervals on the same weekday that are next to each other', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '14:00',
          }),
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '14:00',
            end: '20:00',
          }),
        ],
      })

      expect(court.operatingIntervals).toHaveLength(2)
    })

    it('should accept the same hours on different weekdays', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
          getOperatingInterval({
            weekDay: Weekday.TUESDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })

      expect(court.operatingIntervals).toHaveLength(2)
    })
  })

  describe('when restoring a court', () => {
    it('should keep the stored uuid and reservations', () => {
      const uuid = newUuid<CourtUuid>()
      const operatingIntervals = [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ]
      const reservations = [getReservation({ start: '10:00', end: '11:00' })]

      const court = Court.restore(
        uuid,
        faker.location.street(),
        faker.helpers.enumValue(Sport),
        operatingIntervals,
        reservations,
      )

      expect(court.uuid).toBe(uuid)
      expect(court.activeAndPendingReservations).toEqual(reservations)
    })

    it('should reject overlapping intervals on the same weekday', () => {
      expect(() =>
        Court.restore(
          newUuid<CourtUuid>(),
          faker.location.street(),
          faker.helpers.enumValue(Sport),
          [
            getOperatingInterval({
              weekDay: Weekday.MONDAY,
              start: '09:00',
              end: '14:00',
            }),
            getOperatingInterval({
              weekDay: Weekday.MONDAY,
              start: '13:00',
              end: '20:00',
            }),
          ],
          [],
        ),
      ).toThrow(OverlappingOperatingIntervalsError)
    })
  })

  describe('when reserving a court', () => {
    it('should add a reservation that fits an interval of its weekday', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })
      const reservation = getReservation({
        courtUuid: court.uuid,
        day: MONDAY,
        start: '10:00',
        end: '11:30',
      })

      court.reserveCourt(reservation)

      expect(court.activeAndPendingReservations).toEqual([reservation])
    })

    it('should accept a reservation that matches the interval exactly', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })
      const reservation = getReservation({
        courtUuid: court.uuid,
        day: MONDAY,
        start: '09:00',
        end: '21:00',
      })

      court.reserveCourt(reservation)

      expect(court.activeAndPendingReservations).toEqual([reservation])
    })

    it.each([
      ['starts before opening', '08:00', '10:00'],
      ['ends after closing', '20:00', '22:00'],
      ['is entirely outside the hours', '22:00', '23:00'],
    ])('should reject a reservation that %s', (_case, start, end) => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })

      expect(() =>
        court.reserveCourt(
          getReservation({
            courtUuid: court.uuid,
            day: MONDAY,
            start,
            end,
          }),
        ),
      ).toThrow(ReservationOutsideOperatingHoursError)
      expect(court.activeAndPendingReservations).toEqual([])
    })

    it('should reject a reservation on a weekday the court is closed', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })

      expect(() =>
        court.reserveCourt(
          getReservation({
            courtUuid: court.uuid,
            day: TUESDAY,
            start: '10:00',
            end: '11:00',
          }),
        ),
      ).toThrow(ReservationOutsideOperatingHoursError)
    })

    it('should use the hours of the reservation weekday', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '14:00',
          }),
          getOperatingInterval({
            weekDay: Weekday.TUESDAY,
            start: '16:00',
            end: '21:00',
          }),
        ],
      })

      expect(() =>
        court.reserveCourt(
          getReservation({
            courtUuid: court.uuid,
            day: TUESDAY,
            start: '10:00',
            end: '11:00',
          }),
        ),
      ).toThrow(ReservationOutsideOperatingHoursError)
    })

    it.each([
      ['overlaps the start', '09:30', '10:30'],
      ['overlaps the end', '10:30', '11:30'],
      ['contains it', '09:30', '11:30'],
      ['is inside it', '10:00', '10:30'],
    ])(
      'should reject a reservation that %s of an existing one',
      (_case, start, end) => {
        const court = getCourt({
          operatingIntervals: [
            getOperatingInterval({
              weekDay: Weekday.MONDAY,
              start: '09:00',
              end: '21:00',
            }),
          ],
        })
        const existing = getReservation({
          courtUuid: court.uuid,
          day: MONDAY,
          start: '10:00',
          end: '11:00',
        })
        court.reserveCourt(existing)

        expect(() =>
          court.reserveCourt(
            getReservation({
              courtUuid: court.uuid,
              day: MONDAY,
              start,
              end,
            }),
          ),
        ).toThrow(ReservationOverlapError)
        expect(court.activeAndPendingReservations).toEqual([existing])
      },
    )

    it.each([
      ['right before', '09:00', '10:00'],
      ['right after', '11:00', '12:00'],
    ])(
      'should accept a reservation that ends or starts %s an existing one',
      (_case, start, end) => {
        const court = getCourt({
          operatingIntervals: [
            getOperatingInterval({
              weekDay: Weekday.MONDAY,
              start: '09:00',
              end: '21:00',
            }),
          ],
        })
        court.reserveCourt(
          getReservation({
            courtUuid: court.uuid,
            day: MONDAY,
            start: '10:00',
            end: '11:00',
          }),
        )

        court.reserveCourt(
          getReservation({
            courtUuid: court.uuid,
            day: MONDAY,
            start,
            end,
          }),
        )

        expect(court.activeAndPendingReservations).toHaveLength(2)
      },
    )

    it('should accept the same hours on a different date', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })
      court.reserveCourt(
        getReservation({
          courtUuid: court.uuid,
          day: MONDAY,
          start: '10:00',
          end: '11:00',
        }),
      )

      court.reserveCourt(
        getReservation({
          courtUuid: court.uuid,
          day: NEXT_MONDAY,
          start: '10:00',
          end: '11:00',
        }),
      )

      expect(court.activeAndPendingReservations).toHaveLength(2)
    })
  })
})
