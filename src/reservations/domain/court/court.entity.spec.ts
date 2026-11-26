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
import { getCustomer } from '../../testing/customer.fixtures.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'
import { getReservationRange } from '../../testing/reservation-range.fixtures.js'
import {
  getCheckoutId,
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'
import { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { ReservationNotFoundError } from './reservation-not-found.error.js'
import { CANCELLATION_DEADLINE_IN_HOURS } from '../reservation/reservation.entity.js'
import { CancellationDeadlinePassedError } from '../reservation/cancellation-deadline-passed.error.js'
import { PaymentStatus } from '../payment/payment-status.enum.js'

// Fixed dates so the weekday is known.
const MONDAY = '2026-11-16'
const NEXT_MONDAY = '2026-11-23'
const TUESDAY = '2026-11-17'

describe('Court', () => {
  describe('when creating a court', () => {
    it('should create a court with no reservations', () => {
      const name = faker.location.street()
      const sport = faker.helpers.enumValue(Sport)
      const costPerSlot = faker.number.int({ min: 1, max: 5000 })
      const operatingIntervals = [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ]

      const court = Court.create(name, sport, costPerSlot, operatingIntervals)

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
    it('should keep the stored uuid, cost per slot and reservations', () => {
      const uuid = newUuid<CourtUuid>()
      const costPerSlot = faker.number.int({ min: 1, max: 5000 })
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

    it('should reject overlapping intervals on the same weekday', () => {
      expect(() =>
        Court.restore(
          newUuid<CourtUuid>(),
          faker.location.street(),
          faker.helpers.enumValue(Sport),
          faker.number.int({ min: 1, max: 5000 }),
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
        .withReservation({ day: MONDAY, start: '10:00', end: '11:00' })
        .build()

    it('should add a reservation that fits an interval of its weekday', () => {
      const court = getMondayCourt()
      const customer = getCustomer()
      const range = getReservationRange({
        day: MONDAY,
        start: '10:00',
        end: '11:30',
      })

      court.reserveCourt(customer, range)

      expect(court.activeAndPendingReservations).toHaveLength(1)
      const [reservation] = court.activeAndPendingReservations
      expect(reservation.courtUuid).toBe(court.uuid)
      expect(reservation.customer).toBe(customer)
      expect(reservation.startTime).toBe(range.start)
      expect(reservation.endTime).toBe(range.end)
    })

    it('should charge the reservation with the cost per slot of the court', () => {
      const court = getMondayCourt()
      const range = getReservationRange({
        day: MONDAY,
        start: '10:00',
        end: '11:30',
      })

      court.reserveCourt(getCustomer(), range)

      const [reservation] = court.activeAndPendingReservations
      expect(reservation.payment.amount).toBe(
        range.getReservationSlots() * court.costPerSlot,
      )
    })

    it('should accept a reservation that matches the interval exactly', () => {
      const court = getMondayCourt()

      court.reserveCourt(
        getCustomer(),
        getReservationRange({ day: MONDAY, start: '09:00', end: '21:00' }),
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
          getReservationRange({ day: MONDAY, start, end }),
        ),
      ).toThrow(ReservationOutsideOperatingHoursError)
      expect(court.activeAndPendingReservations).toEqual([])
    })

    it('should reject a reservation on a weekday the court is closed', () => {
      const court = getMondayCourt()

      expect(() =>
        court.reserveCourt(
          getCustomer(),
          getReservationRange({ day: TUESDAY, start: '10:00', end: '11:00' }),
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
          getCustomer(),
          getReservationRange({ day: TUESDAY, start: '10:00', end: '11:00' }),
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
        const court = getMondayCourtWithReservation()
        const [existing] = court.activeAndPendingReservations

        expect(() =>
          court.reserveCourt(
            getCustomer(),
            getReservationRange({ day: MONDAY, start, end }),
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
        const court = getMondayCourtWithReservation()

        court.reserveCourt(
          getCustomer(),
          getReservationRange({ day: MONDAY, start, end }),
        )

        expect(court.activeAndPendingReservations).toHaveLength(2)
      },
    )

    it('should accept the same hours on a different date', () => {
      const court = getMondayCourtWithReservation()

      court.reserveCourt(
        getCustomer(),
        getReservationRange({ day: NEXT_MONDAY, start: '10:00', end: '11:00' }),
      )

      expect(court.activeAndPendingReservations).toHaveLength(2)
    })
  })

  describe('when assigning a checkout id to a reservation', () => {
    it('should assign it to the payment of the reservation', () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations
      const checkoutId = getCheckoutId()

      court.assignReservationCheckoutId(reservation.uuid, checkoutId)

      expect(reservation.payment.checkoutId).toBe(checkoutId)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourt().withReservation().build()

      expect(() =>
        court.assignReservationCheckoutId(
          newUuid<ReservationUuid>(),
          getCheckoutId(),
        ),
      ).toThrow(ReservationNotFoundError)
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

  describe('when activating a reservation', () => {
    it('should activate the reservation', () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations

      const gatewayPaymentId = getGatewayPaymentId()

      court.activateReservation(reservation.uuid, gatewayPaymentId)

      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
      expect(reservation.payment.gatewayPaymentId).toBe(gatewayPaymentId)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourt().withReservation().build()

      expect(() =>
        court.activateReservation(
          newUuid<ReservationUuid>(),
          getGatewayPaymentId(),
        ),
      ).toThrow(ReservationNotFoundError)
    })
  })

  describe('when cancelling a reservation', () => {
    const start = Temporal.PlainDateTime.from('2026-12-10T10:00')
    const deadline = start.subtract({ hours: CANCELLATION_DEADLINE_IN_HOURS })
    const afterDeadline = deadline.add({ minutes: 1 })

    const buildCourtWithActiveReservation = () =>
      buildCourt()
        .withReservation(
          buildReservation({
            status: ReservationStatus.ACTIVE,
            day: '2026-12-10',
            start: '10:00',
          }).withPayment({
            status: PaymentStatus.COMPLETED,
            gatewayPaymentId: getGatewayPaymentId(),
          }),
        )
        .build()

    describe('when checking whether it can be cancelled', () => {
      it('should accept a reservation that can be cancelled without changing it', () => {
        const court = buildCourtWithActiveReservation()
        const [reservation] = court.activeAndPendingReservations

        expect(() =>
          court.ensureReservationCanBeCancelled(reservation.uuid, deadline),
        ).not.toThrow()
        expect(reservation.status).toBe(ReservationStatus.ACTIVE)
        expect(reservation.payment.status).toBe(PaymentStatus.COMPLETED)
      })

      it('should throw the error of a reservation that cannot be cancelled', () => {
        const court = buildCourtWithActiveReservation()
        const [reservation] = court.activeAndPendingReservations

        expect(() =>
          court.ensureReservationCanBeCancelled(
            reservation.uuid,
            afterDeadline,
          ),
        ).toThrow(
          new CancellationDeadlinePassedError(
            afterDeadline,
            deadline,
            CANCELLATION_DEADLINE_IN_HOURS,
          ),
        )
      })

      it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
        const court = buildCourtWithActiveReservation()

        expect(() =>
          court.ensureReservationCanBeCancelled(
            newUuid<ReservationUuid>(),
            deadline,
          ),
        ).toThrow(new ReservationNotFoundError())
      })
    })

    it('should cancel the reservation and request the refund of its payment', () => {
      const court = buildCourtWithActiveReservation()
      const [reservation] = court.activeAndPendingReservations
      const gatewayRefundId = getGatewayRefundId()

      court.cancelReservation(reservation.uuid, deadline, gatewayRefundId)

      expect(reservation.status).toBe(ReservationStatus.CANCELLED)
      expect(reservation.payment.status).toBe(PaymentStatus.REFUND_REQUESTED)
      expect(reservation.payment.gatewayRefundId).toBe(gatewayRefundId)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourtWithActiveReservation()

      expect(() =>
        court.cancelReservation(
          newUuid<ReservationUuid>(),
          deadline,
          getGatewayRefundId(),
        ),
      ).toThrow(new ReservationNotFoundError())
    })
  })

  describe('when confirming the refund of a reservation', () => {
    it('should confirm the refund of its payment', () => {
      const court = buildCourt()
        .withReservation(
          buildReservation({ status: ReservationStatus.CANCELLED }).withPayment(
            {
              status: PaymentStatus.REFUND_REQUESTED,
              gatewayPaymentId: getGatewayPaymentId(),
              gatewayRefundId: getGatewayRefundId(),
            },
          ),
        )
        .build()
      const [reservation] = court.activeAndPendingReservations

      court.confirmReservationRefund(reservation.uuid)

      expect(reservation.payment.status).toBe(PaymentStatus.REFUND_CONFIRMED)
    })

    it('should throw ReservationNotFoundError for a reservation uuid that is not in the court', () => {
      const court = buildCourt().withReservation().build()

      expect(() =>
        court.confirmReservationRefund(newUuid<ReservationUuid>()),
      ).toThrow(new ReservationNotFoundError())
    })
  })
})
