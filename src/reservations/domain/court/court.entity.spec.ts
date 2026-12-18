import { ReservationOverlapError } from './reservation-overlap.error.js'
import { ReservationOutsideOperatingHoursError } from './reservation-outside-operating-hours.error.js'
import { OverlappingOperatingIntervalsError } from './overlapping-operating-intervals.error.js'
import { OperatingHoursInconsistentWithSlotDurationError } from './operating-hours-inconsistent-with-slot-duration.error.js'
import { SlotDuration } from '../shared/slot-duration.value-object.js'
import { faker } from '@faker-js/faker'
import { Court } from './court.entity.js'
import { CourtUuid } from './court-uuid.type.js'
import { Sport } from './sport.enum.js'
import { Weekday } from './week-day.enum.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { getCourt, getOperatingInterval } from '../../testing/court.fixtures.js'
import { getCustomer } from '../../testing/customer.fixtures.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'
import { getReservationRange } from '../../testing/reservation-range.fixtures.js'
import { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { PaymentChannel } from '../shared/payment-channel.enum.js'
import { ReservationNotFoundError } from './reservation-not-found.error.js'
import { SlotDuration } from '../shared/slot-duration.value-object.js'
import { ReservationTimesInconsistentWithSlotDurationError } from './reservation-times-inconsistent-with-slot-duration.error.js'
import { CancellationDeadlinePassedError } from '../reservation/cancellation-deadline-passed.error.js'

// Fixed dates so the weekday is known.
const MONDAY = '2026-11-16'
const NEXT_MONDAY = '2026-11-23'
const TUESDAY = '2026-11-17'

describe('Court', () => {
  describe('when creating a court', () => {
    it('should create a court with no reservations', () => {
      const name = faker.location.street()
      const sport = faker.helpers.enumValue(Sport)
      const costPerSlot = faker.number.int({
        min: 1,
        max: 5000,
      })
      const operatingIntervals = [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ]

      const court = Court.create(
        name,
        sport,
        costPerSlot,
        operatingIntervals,
        SlotDuration.create(30),
      )

      expect(court.uuid).toBeDefined()
      expect(court.name).toBe(name)
      expect(court.sport).toBe(sport)
      expect(court.costPerSlot).toBe(costPerSlot)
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
          })).toThrow(OverlappingOperatingIntervalsError)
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

    it.each([
      ['starts', 30, '09:15', '21:00'],
      ['ends', 30, '09:00', '21:45'],
      ['starts', 60, '09:30', '21:00'],
    ] as const)(
      'should throw OperatingHoursInconsistentWithSlotDurationError for an interval that %s off the slot duration of %s minutes',
      (_case, minutes, start, end) => {
        const interval = getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start,
          end,
        })

        expect(() =>
          getCourt({
            operatingIntervals: [interval],
            slotDuration: SlotDuration.create(minutes),
          })).toThrow(
          new OperatingHoursInconsistentWithSlotDurationError(
            interval.start,
            interval.end,
            minutes,
          ),
        )
      },
    )

    it('should accept an interval from 09:15:00 to 21:45:00 with a slot duration of 15 minutes', () => {
      const court = getCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:15',
            end: '21:45',
          }),
        ],
        slotDuration: SlotDuration.create(15),
      })

      expect(court.operatingIntervals).toHaveLength(1)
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
    it('should keep the stored uuid, cost per slot and reservations', () => {
      const uuid = newUuid<CourtUuid>()
      const costPerSlot = faker.number.int({
        min: 1,
        max: 5000,
      })
      const operatingIntervals = [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ]
      const reservations = [buildReservation().build()]

      const court = Court.restore(
        uuid,
        faker.location.street(),
        faker.helpers.enumValue(Sport),
        costPerSlot,
        operatingIntervals,
        reservations,
      )

      expect(court.uuid).toBe(uuid)
      expect(court.costPerSlot).toBe(costPerSlot)
      expect(court.activeAndPendingReservations).toEqual(reservations)
    })

    it('should accept an interval at 09:15:00', () => {
      const court = Court.restore(
        newUuid<CourtUuid>(),
        faker.location.street(),
        faker.helpers.enumValue(Sport),
        faker.number.int({
          min: 1,
          max: 5000,
        }),
        [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:15',
            end: '21:00',
          }),
        ],
        [],
      )

      expect(court.operatingIntervals).toHaveLength(1)
    })

    it('should reject overlapping intervals on the same weekday', () => {
      expect(() =>
        Court.restore(
          newUuid<CourtUuid>(),
          faker.location.street(),
          faker.helpers.enumValue(Sport),
          faker.number.int({
            min: 1,
            max: 5000,
          }),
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
        )).toThrow(OverlappingOperatingIntervalsError)
    })
  })

  describe('when reserving a court', () => {
    const thirtyMinutes = SlotDuration.create(30)
    const buildMondayCourt = () =>
      buildCourt({
        operatingIntervals: [
          getOperatingInterval({
            weekDay: Weekday.MONDAY,
            start: '09:00',
            end: '21:00',
          }),
        ],
      })
    const getMondayCourt = (): Court => buildMondayCourt().build()
    // A Monday court that already has a reservation from 10:00 to 11:00.
    const getMondayCourtWithReservation = (): Court =>
      buildMondayCourt()
        .withReservation({
          day: MONDAY,
          start: '10:00',
          end: '11:00',
        })
        .build()

    it('should add a reservation that fits an interval of its weekday', () => {
      const court = getMondayCourt()
      const customer = getCustomer()
      const range = getReservationRange({
        day: MONDAY,
        start: '10:00',
        end: '11:30',
      })

      const { reservation } = court.reserveCourt(customer, range, PaymentChannel.ONLINE, thirtyMinutes)

      expect(court.activeAndPendingReservations).toEqual([reservation])
      expect(reservation.courtUuid).toBe(court.uuid)
      expect(reservation.customer).toBe(customer)
      expect(reservation.startTime).toBe(range.start)
      expect(reservation.endTime).toBe(range.end)
    })

    it.each([
      ['starts', '10:15', '11:00', '2026-11-16T10:15', '2026-11-16T11:00'],
      ['ends', '10:00', '10:45', '2026-11-16T10:00', '2026-11-16T10:45'],
    ])(
      'should reject a reservation that %s at a minute that is not a multiple of a 30-minute slot',
      (_case, start, end, expectedStart, expectedEnd) => {
        const court = getMondayCourt()

        expect(() =>
          court.reserveCourt(
            getCustomer(),
            getReservationRange({
              day: MONDAY,
              start,
              end,
            }),
            PaymentChannel.ONLINE,
            thirtyMinutes,
          )).toThrow(
          new ReservationTimesInconsistentWithSlotDurationError(
            Temporal.PlainDateTime.from(expectedStart),
            Temporal.PlainDateTime.from(expectedEnd),
            30,
          ),
        )
        expect(court.activeAndPendingReservations).toEqual([])
      },
    )

    it('should check the times against the slot duration before the operating hours', () => {
      const court = getMondayCourt()

      expect(() =>
        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: MONDAY,
            start: '07:15',
            end: '08:00',
          }),
          PaymentChannel.ONLINE,
          thirtyMinutes,
        )).toThrow(ReservationTimesInconsistentWithSlotDurationError)
    })

    it('should accept a reservation at a quarter of an hour and price it with a 15-minute slot', () => {
      const court = getMondayCourt()

      const { amount } = court.reserveCourt(
        getCustomer(),
        getReservationRange({
          day: MONDAY,
          start: '10:15',
          end: '11:00',
        }),
        PaymentChannel.ONLINE,
        SlotDuration.create(15),
      )

      expect(amount).toBe(3 * court.costPerSlot)
    })

    it('should reject a reservation at half past with a 60-minute slot', () => {
      const court = getMondayCourt()

      expect(() =>
        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: MONDAY,
            start: '10:30',
            end: '11:30',
          }),
          PaymentChannel.ONLINE,
          SlotDuration.create(60),
        )).toThrow(ReservationTimesInconsistentWithSlotDurationError)
    })

    describe('when the court has a stored reservation made with another slot duration', () => {
      const sixtyMinutes = SlotDuration.create(60)
      const getCourtWithReservationAtHalfPast = (): Court =>
        buildMondayCourt()
          .withReservation({
            day: MONDAY,
            start: '10:30',
            end: '11:30',
          })
          .build()

      it('should accept a new reservation that does not overlap it', () => {
        const court = getCourtWithReservationAtHalfPast()

        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: MONDAY,
            start: '12:00',
            end: '13:00',
          }),
          PaymentChannel.ONLINE,
          sixtyMinutes,
        )

        expect(court.activeAndPendingReservations).toHaveLength(2)
      })

      it('should reject a new reservation that overlaps it', () => {
        const court = getCourtWithReservationAtHalfPast()

        expect(() =>
          court.reserveCourt(
            getCustomer(),
            getReservationRange({
              day: MONDAY,
              start: '11:00',
              end: '12:00',
            }),
            PaymentChannel.ONLINE,
            sixtyMinutes,
          )).toThrow(ReservationOverlapError)
      })
    })

    it('should return the amount of the reservation: its slots by the cost per slot of the court', () => {
      const court = getMondayCourt()

      const { amount } = court.reserveCourt(
        getCustomer(),
        getReservationRange({
          day: MONDAY,
          start: '10:00',
          end: '11:30',
        }),
        PaymentChannel.ONLINE,
        thirtyMinutes,
      )

      expect(amount).toBe(3 * court.costPerSlot)
    })

    it('should add an active reservation that blocks an overlapping one when it is paid at the desk', () => {
      const court = getMondayCourt()

      const { reservation } = court.reserveCourt(
        getCustomer(),
        getReservationRange({
          day: MONDAY,
          start: '10:00',
          end: '11:00',
        }),
        PaymentChannel.DESK,
        thirtyMinutes,
      )

      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
      expect(() =>
        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: MONDAY,
            start: '10:30',
            end: '11:30',
          }),
          PaymentChannel.ONLINE,
          thirtyMinutes,
        )).toThrow(ReservationOverlapError)
    })

    it('should accept a reservation that matches the interval exactly', () => {
      const court = getMondayCourt()

      court.reserveCourt(
        getCustomer(),
        getReservationRange({
          day: MONDAY,
          start: '09:00',
          end: '21:00',
        }),
        PaymentChannel.ONLINE,
        thirtyMinutes,
      )

      expect(court.activeAndPendingReservations).toHaveLength(1)
    })

    it.each([
      ['starts before opening', '08:00', '10:00'],
      ['ends after closing', '20:00', '22:00'],
      ['is entirely outside the hours', '22:00', '23:00'],
    ])('should reject a reservation that %s', (_case, start, end) => {
      const court = getMondayCourt()

      expect(() =>
        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: MONDAY,
            start,
            end,
          }),
          PaymentChannel.ONLINE,
          thirtyMinutes,
        )).toThrow(ReservationOutsideOperatingHoursError)
      expect(court.activeAndPendingReservations).toEqual([])
    })

    it('should reject a reservation on a weekday the court is closed', () => {
      const court = getMondayCourt()

      expect(() =>
        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: TUESDAY,
            start: '10:00',
            end: '11:00',
          }),
          PaymentChannel.ONLINE,
          thirtyMinutes,
        )).toThrow(ReservationOutsideOperatingHoursError)
    })

    it('should reject a reservation that fits the hours of another weekday but not those of its own', () => {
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
          getCustomer(),
          getReservationRange({
            day: TUESDAY,
            start: '10:00',
            end: '11:00',
          }),
          PaymentChannel.ONLINE,
          thirtyMinutes,
        )).toThrow(ReservationOutsideOperatingHoursError)
    })

    it.each([
      ['overlaps the start', '09:30', '10:30'],
      ['overlaps the end', '10:30', '11:30'],
      ['contains it', '09:30', '11:30'],
      ['is inside it', '10:00', '10:30'],
    ])(
      'should reject a reservation that %s of an existing one',
      (_case, start, end) => {
        const court = getMondayCourtWithReservation()
        const [existing] = court.activeAndPendingReservations

        expect(() =>
          court.reserveCourt(
            getCustomer(),
            getReservationRange({
              day: MONDAY,
              start,
              end,
            }),
            PaymentChannel.ONLINE,
            thirtyMinutes,
          )).toThrow(ReservationOverlapError)
        expect(court.activeAndPendingReservations).toEqual([existing])
      },
    )

    it.each([
      ['right before', '09:00', '10:00'],
      ['right after', '11:00', '12:00'],
    ])(
      'should accept a reservation that ends or starts %s an existing one',
      (_case, start, end) => {
        const court = getMondayCourtWithReservation()

        court.reserveCourt(
          getCustomer(),
          getReservationRange({
            day: MONDAY,
            start,
            end,
          }),
          PaymentChannel.ONLINE,
          thirtyMinutes,
        )

        expect(court.activeAndPendingReservations).toHaveLength(2)
      },
    )

    it('should accept a reservation with the same hours as an existing one on another date', () => {
      const court = getMondayCourtWithReservation()

      court.reserveCourt(
        getCustomer(),
        getReservationRange({
          day: NEXT_MONDAY,
          start: '10:00',
          end: '11:00',
        }),
        PaymentChannel.ONLINE,
        thirtyMinutes,
      )

      expect(court.activeAndPendingReservations).toHaveLength(2)
    })
  })

  describe('when expiring a reservation', () => {
    it('should expire the reservation', () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations

      court.expireReservation(reservation.uuid)

      expect(reservation.status).toBe(ReservationStatus.EXPIRED)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourt().withReservation().build()

      expect(() => court.expireReservation(newUuid<ReservationUuid>())).toThrow(
        ReservationNotFoundError,
      )
    })
  })

  describe('when finding a reservation', () => {
    it('should return the reservation of the court with that uuid', () => {
      const court = buildCourt()
        .withReservation({
          start: '10:00',
          end: '11:00',
        })
        .withReservation({
          start: '12:00',
          end: '13:00',
        })
        .build()
      const [, reservation] = court.activeAndPendingReservations

      expect(court.findReservation(reservation.uuid)).toBe(reservation)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourt().withReservation().build()

      expect(() => court.findReservation(newUuid<ReservationUuid>())).toThrow(
        new ReservationNotFoundError(),
      )
    })
  })

  describe('when activating a reservation', () => {
    it('should activate the reservation and say it did', () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations

      const activated = court.activateReservation(reservation.uuid)

      expect(activated).toBe(true)
      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
    })

    it('should say it did not activate a reservation that already was active', () => {
      const court = buildCourt()
        .withReservation({ status: ReservationStatus.ACTIVE })
        .build()
      const [reservation] = court.activeAndPendingReservations

      expect(court.activateReservation(reservation.uuid)).toBe(false)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourt().withReservation().build()

      expect(() =>
        court.activateReservation(newUuid<ReservationUuid>())).toThrow(ReservationNotFoundError)
    })
  })

  describe('when canceling a reservation', () => {
    const DEADLINE_IN_HOURS = 24
    const start = Temporal.PlainDateTime.from('2026-12-10T10:00')
    const deadline = start.subtract({ hours: DEADLINE_IN_HOURS })
    const afterDeadline = deadline.add({ minutes: 1 })

    const buildCourtWithActiveReservation = () =>
      buildCourt()
        .withReservation({
          status: ReservationStatus.ACTIVE,
          day: '2026-12-10',
          start: '10:00',
        })
        .build()

    describe('when checking whether it can be canceled', () => {
      it('should accept an active reservation before its deadline without changing it', () => {
        const court = buildCourtWithActiveReservation()
        const [reservation] = court.activeAndPendingReservations

        expect(() =>
          court.ensureReservationCanBeCanceled(
            reservation.uuid,
            deadline,
            DEADLINE_IN_HOURS,
          )).not.toThrow()
        expect(reservation.status).toBe(ReservationStatus.ACTIVE)
      })

      it('should throw CancellationDeadlinePassedError for a reservation past its deadline', () => {
        const court = buildCourtWithActiveReservation()
        const [reservation] = court.activeAndPendingReservations

        expect(() =>
          court.ensureReservationCanBeCanceled(
            reservation.uuid,
            afterDeadline,
            DEADLINE_IN_HOURS,
          )).toThrow(
          new CancellationDeadlinePassedError(
            afterDeadline,
            deadline,
            DEADLINE_IN_HOURS,
          ),
        )
      })

      it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
        const court = buildCourtWithActiveReservation()

        expect(() =>
          court.ensureReservationCanBeCanceled(
            newUuid<ReservationUuid>(),
            deadline,
            DEADLINE_IN_HOURS,
          )).toThrow(new ReservationNotFoundError())
      })
    })

    it('should cancel the reservation', () => {
      const court = buildCourtWithActiveReservation()
      const [reservation] = court.activeAndPendingReservations

      court.cancelReservation(reservation.uuid, deadline, DEADLINE_IN_HOURS)

      expect(reservation.status).toBe(ReservationStatus.CANCELED)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourtWithActiveReservation()

      expect(() =>
        court.cancelReservation(
          newUuid<ReservationUuid>(),
          deadline,
          DEADLINE_IN_HOURS,
        )).toThrow(new ReservationNotFoundError())
    })

    describe('when its payment has already been refunded', () => {
      it('should cancel the reservation', () => {
        const court = buildCourtWithActiveReservation()
        const [reservation] = court.activeAndPendingReservations

        court.cancelReservationAfterRefund(reservation.uuid)

        expect(reservation.status).toBe(ReservationStatus.CANCELED)
      })

      it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
        const court = buildCourtWithActiveReservation()

        expect(() =>
          court.cancelReservationAfterRefund(newUuid<ReservationUuid>())).toThrow(new ReservationNotFoundError())
      })
    })
  })
})
