import { ReservationStatusNotValidForExpirationError } from './reservation-status-not-valid-for-expiration.error.js'
import { ReservationStatusNotValidForActivationError } from './reservation-status-not-valid-for-activation.error.js'
import { ReservationStatusNotValidForCancellationError } from './reservation-status-not-valid-for-cancellation.error.js'
import { CancellationDeadlinePassedError } from './cancellation-deadline-passed.error.js'
import { InvalidDeadlineInHoursError } from './invalid-deadline-in-hours.error.js'
import { PendingReservationWithoutExpirationError } from './pending-reservation-without-expiration.error.js'
import { PaymentChannel } from '../shared/payment-channel.enum.js'
import { faker } from '@faker-js/faker'
import {
  EXPIRATION_TIME_IN_MINUTES,
  Reservation,
} from './reservation.entity.js'
import { ReservationUuid } from './reservation-uuid.type.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { SlotDuration } from '../shared/slot-duration.value-object.js'
import { getCustomer } from '../../testing/customer.fixtures.js'
import {
  getReservationDate,
  getRandomDay,
} from '../../testing/reservation-date.fixtures.js'
import { getReservation } from '../../testing/reservation.fixtures.js'
import { getReservationRange } from '../../testing/reservation-range.fixtures.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'

describe('Reservation', () => {
  describe('when creating a reservation', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('should create a reservation', () => {
      const courtUuid = newUuid<CourtUuid>()
      const customer = getCustomer()
      const range = getReservationRange({
        start: '10:00',
        end: '11:30',
      })

      const reservation = Reservation.create(
        courtUuid,
        customer,
        range,
        PaymentChannel.ONLINE,
      )

      expect(reservation.uuid).toBeDefined()
      expect(reservation.courtUuid).toBe(courtUuid)
      expect(reservation.customer).toBe(customer)
      expect(reservation.startTime).toBe(range.start)
      expect(reservation.endTime).toBe(range.end)
      expect(reservation.status).toBe(ReservationStatus.PENDING)
    })

    it('should create an active reservation that does not expire when it is paid at the desk', () => {
      const reservation = Reservation.create(
        newUuid<CourtUuid>(),
        getCustomer(),
        getReservationRange({
          start: '10:00',
          end: '11:00',
        }),
        PaymentChannel.DESK,
      )

      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
      expect(reservation.expiresAt).toBeNull()
    })

    it(`should expire ${EXPIRATION_TIME_IN_MINUTES} minutes after being created`, () => {
      const now = faker.date.recent()
      vi.useFakeTimers({ now })

      const reservation = getReservation({
        start: '10:00',
        end: '11:00',
      })

      expect(reservation.expiresAt).toEqual(
        new Date(now.getTime() + EXPIRATION_TIME_IN_MINUTES * 60 * 1000),
      )
    })

    it('should generate a different uuid for each reservation', () => {
      const create = (): Reservation =>
        getReservation({
          start: '10:00',
          end: '11:00',
        })

      expect(create().uuid).not.toBe(create().uuid)
    })
  })

  describe('when restoring a reservation', () => {
    it('should keep the stored uuid, expiration and status', () => {
      const uuid = newUuid<ReservationUuid>()
      const expiresAt = faker.date.past()
      const status = faker.helpers.enumValue(ReservationStatus)
      const day = getRandomDay()

      const reservation = Reservation.restore(
        uuid,
        newUuid<CourtUuid>(),
        getCustomer(),
        getReservationDate({
          day,
          time: '10:00',
        }),
        getReservationDate({
          day,
          time: '11:00',
        }),
        expiresAt,
        status,
      )

      expect(reservation.uuid).toBe(uuid)
      expect(reservation.expiresAt).toBe(expiresAt)
      expect(reservation.status).toBe(status)
    })

    it('should keep a null expiration of a reservation that is not pending', () => {
      const reservation = buildReservation({
        status: ReservationStatus.ACTIVE,
        expiresAt: null,
      }).build()

      expect(reservation.expiresAt).toBeNull()
    })

    it('should reject a pending reservation without an expiration', () => {
      expect(() =>
        buildReservation({
          status: ReservationStatus.PENDING,
          expiresAt: null,
        }).build()).toThrow(PendingReservationWithoutExpirationError)
    })

    it('should reject a reservation that does not start before it ends', () => {
      const day = getRandomDay()

      expect(() =>
        Reservation.restore(
          newUuid<ReservationUuid>(),
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({
            day,
            time: '11:00',
          }),
          getReservationDate({
            day,
            time: '10:00',
          }),
          faker.date.past(),
          ReservationStatus.ACTIVE,
        )).toThrow('Start time must be before end time.')
    })

    it('should reject a reservation that ends on a later date', () => {
      expect(() =>
        Reservation.restore(
          newUuid<ReservationUuid>(),
          newUuid<CourtUuid>(),
          getCustomer(),
          getReservationDate({
            day: '2026-04-20',
            time: '23:00',
          }),
          getReservationDate({
            day: '2026-04-21',
            time: '00:30',
          }),
          faker.date.past(),
          ReservationStatus.ACTIVE,
        )).toThrow('Reservation must start and end on the same date.')
    })
  })

  describe('when getting its slots', () => {
    it('should return the number of slots between its start and its end', () => {
      const reservation = buildReservation({
        start: '10:00',
        end: '11:30',
      }).build()

      expect(reservation.getReservationSlots(SlotDuration.create(30))).toBe(3)
    })
  })

  describe('when expiring a reservation', () => {
    it('should expire a pending reservation', () => {
      const reservation = buildReservation().build()

      reservation.expire()

      expect(reservation.status).toBe(ReservationStatus.EXPIRED)
    })

    it.each([
      ReservationStatus.ACTIVE,
      ReservationStatus.CANCELED,
      ReservationStatus.COMPLETED,
      ReservationStatus.EXPIRED,
    ])('should reject a reservation in status %s', (status) => {
      const reservation = buildReservation({ status }).build()

      expect(() => reservation.expire()).toThrow(
        ReservationStatusNotValidForExpirationError,
      )
      expect(reservation.status).toBe(status)
    })
  })

  describe('when activating a reservation', () => {
    it('should activate a pending reservation and say it did', () => {
      const reservation = buildReservation().build()

      const activated = reservation.activate()

      expect(activated).toBe(true)
      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
    })

    it.each([ReservationStatus.ACTIVE, ReservationStatus.COMPLETED])(
      'should leave a reservation in status %s unchanged and say it did not activate it',
      (status) => {
        const reservation = buildReservation({ status }).build()

        const activated = reservation.activate()

        expect(activated).toBe(false)
        expect(reservation.status).toBe(status)
      },
    )

    it.each([ReservationStatus.EXPIRED, ReservationStatus.CANCELED])(
      'should throw ReservationStatusNotValidForActivationError for a reservation in status %s',
      (status) => {
        const reservation = buildReservation({ status }).build()

        expect(() => reservation.activate()).toThrow(
          ReservationStatusNotValidForActivationError,
        )
        expect(reservation.status).toBe(status)
      },
    )
  })

  describe('when canceling a reservation', () => {
    const DEADLINE_IN_HOURS = 24
    const start = Temporal.PlainDateTime.from('2026-12-10T10:00')
    const deadline = start.subtract({ hours: DEADLINE_IN_HOURS })
    const beforeDeadline = deadline.subtract({ nanoseconds: 1 })
    const afterDeadline = deadline.add({ nanoseconds: 1 })

    const buildActiveReservation = (
      status: ReservationStatus = ReservationStatus.ACTIVE,
    ) => buildReservation({
      status,
      day: '2026-12-10',
      start: '10:00',
    }).build()

    describe('when checking whether it can be canceled', () => {
      it.each([
        ['one nanosecond before the deadline', beforeDeadline],
        ['at the deadline', deadline],
      ])(
        'should accept an active reservation %s without changing it',
        (_, requestedAt) => {
          const reservation = buildActiveReservation()

          expect(() =>
            reservation.ensureCanBeCanceled(requestedAt, DEADLINE_IN_HOURS)).not.toThrow()
          expect(reservation.status).toBe(ReservationStatus.ACTIVE)
        },
      )

      it.each([
        ReservationStatus.PENDING,
        ReservationStatus.EXPIRED,
        ReservationStatus.CANCELED,
        ReservationStatus.COMPLETED,
      ])(
        'should throw ReservationStatusNotValidForCancellationError for a reservation in status %s',
        (status) => {
          const reservation = buildActiveReservation(status)

          expect(() =>
            reservation.ensureCanBeCanceled(deadline, DEADLINE_IN_HOURS)).toThrow(new ReservationStatusNotValidForCancellationError(status))
        },
      )

      it('should throw CancellationDeadlinePassedError one nanosecond after the deadline', () => {
        const reservation = buildActiveReservation()

        expect(() =>
          reservation.ensureCanBeCanceled(afterDeadline, DEADLINE_IN_HOURS)).toThrow(
          new CancellationDeadlinePassedError(
            afterDeadline,
            deadline,
            DEADLINE_IN_HOURS,
          ),
        )
      })

      it.each([-1, 1.5])(
        'should throw InvalidDeadlineInHoursError for a deadline of %s hours',
        (deadlineInHours) => {
          const reservation = buildActiveReservation()

          expect(() =>
            reservation.ensureCanBeCanceled(deadline, deadlineInHours)).toThrow(new InvalidDeadlineInHoursError(deadlineInHours))
        },
      )
    })

    it('should cancel an active reservation', () => {
      const reservation = buildActiveReservation()

      reservation.cancel(deadline, DEADLINE_IN_HOURS)

      expect(reservation.status).toBe(ReservationStatus.CANCELED)
    })

    it('should leave a canceled reservation unchanged', () => {
      const reservation = buildActiveReservation(ReservationStatus.CANCELED)

      reservation.cancel(afterDeadline, DEADLINE_IN_HOURS)

      expect(reservation.status).toBe(ReservationStatus.CANCELED)
    })

    it('should not cancel a reservation whose cancellation deadline has passed', () => {
      const reservation = buildActiveReservation()

      expect(() =>
        reservation.cancel(afterDeadline, DEADLINE_IN_HOURS)).toThrow(
        new CancellationDeadlinePassedError(
          afterDeadline,
          deadline,
          DEADLINE_IN_HOURS,
        ),
      )
      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
    })

    it.each([
      ReservationStatus.PENDING,
      ReservationStatus.EXPIRED,
      ReservationStatus.COMPLETED,
    ])('should not cancel a reservation in status %s', (status) => {
      const reservation = buildActiveReservation(status)

      expect(() => reservation.cancel(deadline, DEADLINE_IN_HOURS)).toThrow(
        new ReservationStatusNotValidForCancellationError(status),
      )
      expect(reservation.status).toBe(status)
    })

    describe('when its payment has already been refunded', () => {
      it('should cancel an active reservation', () => {
        const reservation = buildActiveReservation()

        reservation.cancelAfterRefund()

        expect(reservation.status).toBe(ReservationStatus.CANCELED)
      })

      it('should leave a canceled reservation unchanged', () => {
        const reservation = buildActiveReservation(ReservationStatus.CANCELED)

        reservation.cancelAfterRefund()

        expect(reservation.status).toBe(ReservationStatus.CANCELED)
      })

      it.each([
        ReservationStatus.PENDING,
        ReservationStatus.EXPIRED,
        ReservationStatus.COMPLETED,
      ])('should not cancel a reservation in status %s', (status) => {
        const reservation = buildActiveReservation(status)

        expect(() => reservation.cancelAfterRefund()).toThrow(
          new ReservationStatusNotValidForCancellationError(status),
        )
        expect(reservation.status).toBe(status)
      })
    })
  })
})
