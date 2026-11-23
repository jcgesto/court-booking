import { CancelledReservationCannotBeCompletedError } from './cancelled-reservation-cannot-be-completed.error.js'
import { ReservationAlreadyCompletedError } from './reservation-already-completed.error.js'
import { ReservationAlreadyCancelledError } from './reservation-already-cancelled.error.js'
import { ReservationNotPendingError } from './reservation-not-pending.error.js'
import { ReservationStatusNotValidForExpirationError } from './reservation-status-not-valid-for-expiration.error.js'
import { faker } from '@faker-js/faker'
import {
  EXPIRATION_TIME_IN_MINUTES,
  Reservation,
} from './reservation.entity.js'
import { ReservationUuid } from './reservation-uuid.type.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../court/court-uuid.type.js'
import { ReservationStatus } from '../shared/reservation-status.enum.js'
import { getCustomer } from '../../testing/customer.fixtures.js'
import {
  getReservationDate,
  getRandomDay,
} from '../../testing/reservation-date.fixtures.js'
import { getReservation } from '../../testing/reservation.fixtures.js'
import { getReservationRange } from '../../testing/reservation-range.fixtures.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'
import { PaymentStatus } from '../payment/payment-status.enum.js'

describe('Reservation', () => {
  describe('when creating a reservation', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('should create a reservation', () => {
      const courtUuid = newUuid<CourtUuid>()
      const customer = getCustomer()
      const range = getReservationRange({ start: '10:00', end: '11:30' })

      const reservation = Reservation.create(
        courtUuid,
        customer,
        range,
        faker.number.int({ min: 1, max: 5000 }),
      )

      expect(reservation.uuid).toBeDefined()
      expect(reservation.courtUuid).toBe(courtUuid)
      expect(reservation.customer).toBe(customer)
      expect(reservation.startTime).toBe(range.start)
      expect(reservation.endTime).toBe(range.end)
      expect(reservation.status).toBe(ReservationStatus.PENDING)
    })

    it('should request a payment for the cost of its slots', () => {
      const range = getReservationRange({ start: '10:00', end: '11:30' })
      const costPerSlot = faker.number.int({ min: 1, max: 5000 })

      const reservation = Reservation.create(
        newUuid<CourtUuid>(),
        getCustomer(),
        range,
        costPerSlot,
      )

      expect(reservation.payment.amount).toBe(
        range.getReservationSlots() * costPerSlot,
      )
      expect(reservation.payment.status).toBe(PaymentStatus.REGISTERED)
    })

    it(`should expire ${EXPIRATION_TIME_IN_MINUTES} minutes after being created`, () => {
      const now = faker.date.recent()
      vi.useFakeTimers({ now })

      const reservation = getReservation({ start: '10:00', end: '11:00' })

      expect(reservation.expiresAt).toEqual(
        new Date(now.getTime() + EXPIRATION_TIME_IN_MINUTES * 60 * 1000),
      )
    })

    it('should generate a different uuid for each reservation', () => {
      const create = (): Reservation =>
        getReservation({ start: '10:00', end: '11:00' })

      expect(create().uuid).not.toBe(create().uuid)
    })
  })

  describe('when restoring a reservation', () => {
    it('should keep the stored uuid, payment, expiration and status', () => {
      const uuid = newUuid<ReservationUuid>()
      const payment = buildPayment().build()
      const expiresAt = faker.date.past()
      const status = faker.helpers.enumValue(ReservationStatus)
      const day = getRandomDay()

      const reservation = Reservation.restore(
        uuid,
        newUuid<CourtUuid>(),
        getCustomer(),
        payment,
        getReservationDate({ day, time: '10:00' }),
        getReservationDate({ day, time: '11:00' }),
        expiresAt,
        status,
      )

      expect(reservation.uuid).toBe(uuid)
      expect(reservation.payment).toBe(payment)
      expect(reservation.expiresAt).toBe(expiresAt)
      expect(reservation.status).toBe(status)
    })

    it('should reject a reservation that does not start before it ends', () => {
      const day = getRandomDay()

      expect(() =>
        Reservation.restore(
          newUuid<ReservationUuid>(),
          newUuid<CourtUuid>(),
          getCustomer(),
          buildPayment().build(),
          getReservationDate({ day, time: '11:00' }),
          getReservationDate({ day, time: '10:00' }),
          faker.date.past(),
          ReservationStatus.ACTIVE,
        ),
      ).toThrow('Start time must be before end time.')
    })

    it('should reject a reservation that ends on a later date', () => {
      expect(() =>
        Reservation.restore(
          newUuid<ReservationUuid>(),
          newUuid<CourtUuid>(),
          getCustomer(),
          buildPayment().build(),
          getReservationDate({ day: '2026-04-20', time: '23:00' }),
          getReservationDate({ day: '2026-04-21', time: '00:30' }),
          faker.date.past(),
          ReservationStatus.ACTIVE,
        ),
      ).toThrow('Reservation must start and end on the same date.')
    })
  })

  describe('when cancelling a reservation', () => {
    it.each([ReservationStatus.PENDING, ReservationStatus.ACTIVE])(
      'should cancel a %s reservation',
      (status) => {
        const reservation = buildReservation({ status }).build()

        reservation.cancel()

        expect(reservation.status).toBe(ReservationStatus.CANCELLED)
      },
    )

    it('should reject cancelling a reservation that is already cancelled', () => {
      const reservation = buildReservation({
        status: ReservationStatus.CANCELLED,
      }).build()

      expect(() => reservation.cancel()).toThrow(
        ReservationAlreadyCancelledError,
      )
    })

    it('should reject cancelling a reservation that is already completed', () => {
      const reservation = buildReservation({
        status: ReservationStatus.COMPLETED,
      }).build()

      expect(() => reservation.cancel()).toThrow(
        ReservationAlreadyCompletedError,
      )
      expect(reservation.status).toBe(ReservationStatus.COMPLETED)
    })
  })

  describe('when completing a reservation', () => {
    it.each([ReservationStatus.PENDING, ReservationStatus.ACTIVE])(
      'should complete a %s reservation',
      (status) => {
        const reservation = buildReservation({ status }).build()

        reservation.complete()

        expect(reservation.status).toBe(ReservationStatus.COMPLETED)
      },
    )

    it('should leave a completed reservation completed', () => {
      const reservation = buildReservation({
        status: ReservationStatus.COMPLETED,
      }).build()

      reservation.complete()

      expect(reservation.status).toBe(ReservationStatus.COMPLETED)
    })

    it('should reject completing a cancelled reservation', () => {
      const reservation = buildReservation({
        status: ReservationStatus.CANCELLED,
      }).build()

      expect(() => reservation.complete()).toThrow(
        CancelledReservationCannotBeCompletedError,
      )
      expect(reservation.status).toBe(ReservationStatus.CANCELLED)
    })
  })

  describe('when assigning a checkout id', () => {
    it('should assign it to the payment of a pending reservation', () => {
      const reservation = buildReservation().build()
      const checkoutId = getCheckoutId()

      reservation.assignCheckoutId(checkoutId)

      expect(reservation.payment.checkoutId).toBe(checkoutId)
    })

    it.each([
      ReservationStatus.ACTIVE,
      ReservationStatus.CANCELLED,
      ReservationStatus.COMPLETED,
    ])('should reject a reservation in status %s', (status) => {
      const reservation = buildReservation({ status }).build()

      expect(() => reservation.assignCheckoutId(getCheckoutId())).toThrow(
        ReservationNotPendingError,
      )
      expect(reservation.payment.checkoutId).toBeNull()
    })
  })

  describe('when expiring a reservation', () => {
    it('should expire a pending reservation and its payment', () => {
      const reservation = buildReservation().build()

      reservation.expire()

      expect(reservation.status).toBe(ReservationStatus.EXPIRED)
      expect(reservation.payment.status).toBe(PaymentStatus.EXPIRED)
    })

    it.each([
      ReservationStatus.ACTIVE,
      ReservationStatus.CANCELLED,
      ReservationStatus.COMPLETED,
      ReservationStatus.EXPIRED,
    ])('should reject a reservation in status %s', (status) => {
      const reservation = buildReservation({ status }).build()

      expect(() => reservation.expire()).toThrow(
        ReservationStatusNotValidForExpirationError,
      )
      expect(reservation.status).toBe(status)
      expect(reservation.payment.status).toBe(PaymentStatus.REGISTERED)
    })
  })
})
