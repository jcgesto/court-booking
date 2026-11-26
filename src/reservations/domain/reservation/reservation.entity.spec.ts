import { ReservationNotPendingError } from './reservation-not-pending.error.js'
import { ReservationStatusNotValidForExpirationError } from './reservation-status-not-valid-for-expiration.error.js'
import { ReservationStatusNotValidForActivationError } from './reservation-status-not-valid-for-activation.error.js'
import { ReservationStatusNotValidForCancelationError } from './reservation-status-not-valid-for-cancelation.error.js'
import { CancellationDeadlinePassedError } from './cancellation-deadline-passed.error.js'
import { NothingChargedToRefundError } from '../payment/nothing-charged-to-refund.error.js'
import { faker } from '@faker-js/faker'
import {
  CANCELLATION_DEADLINE_IN_HOURS,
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
import {
  getCheckoutId,
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'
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

  describe('when activating a reservation', () => {
    it('should activate a pending reservation and complete its payment with the gateway payment id', () => {
      const reservation = buildReservation().build()
      const gatewayPaymentId = getGatewayPaymentId()

      reservation.activate(gatewayPaymentId)

      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
      expect(reservation.payment.status).toBe(PaymentStatus.COMPLETED)
      expect(reservation.payment.gatewayPaymentId).toBe(gatewayPaymentId)
    })

    it.each([ReservationStatus.ACTIVE, ReservationStatus.COMPLETED])(
      'should leave a reservation in status %s and its payment unchanged',
      (status) => {
        const reservation = buildReservation({ status })
          .withPayment({ status: PaymentStatus.COMPLETED })
          .build()

        reservation.activate(getGatewayPaymentId())

        expect(reservation.status).toBe(status)
        expect(reservation.payment.status).toBe(PaymentStatus.COMPLETED)
      },
    )

    it.each([ReservationStatus.EXPIRED, ReservationStatus.CANCELLED])(
      'should throw ReservationStatusNotValidForActivationError for a reservation in status %s',
      (status) => {
        const reservation = buildReservation({ status }).build()

        expect(() => reservation.activate(getGatewayPaymentId())).toThrow(
          ReservationStatusNotValidForActivationError,
        )
        expect(reservation.status).toBe(status)
        expect(reservation.payment.status).toBe(PaymentStatus.REGISTERED)
      },
    )
  })

  describe('when cancelling a reservation', () => {
    const start = Temporal.PlainDateTime.from('2026-12-10T10:00')
    const deadline = start.subtract({ hours: CANCELLATION_DEADLINE_IN_HOURS })
    const afterDeadline = deadline.add({ minutes: 1 })

    const buildActiveReservation = (
      status: ReservationStatus = ReservationStatus.ACTIVE,
    ) =>
      buildReservation({ status, day: '2026-12-10', start: '10:00' })
        .withPayment({
          status: PaymentStatus.COMPLETED,
          gatewayPaymentId: getGatewayPaymentId(),
        })
        .build()

    describe('when checking whether it can be cancelled', () => {
      it(`should accept an active reservation up to ${CANCELLATION_DEADLINE_IN_HOURS} hours before it starts without changing it`, () => {
        const reservation = buildActiveReservation()

        expect(() => reservation.ensureCanBeCancelled(deadline)).not.toThrow()
        expect(reservation.status).toBe(ReservationStatus.ACTIVE)
        expect(reservation.payment.status).toBe(PaymentStatus.COMPLETED)
      })

      it.each([
        ReservationStatus.PENDING,
        ReservationStatus.EXPIRED,
        ReservationStatus.CANCELLED,
        ReservationStatus.COMPLETED,
      ])(
        'should throw ReservationStatusNotValidForCancelationError for a reservation in status %s',
        (status) => {
          const reservation = buildActiveReservation(status)

          expect(() => reservation.ensureCanBeCancelled(deadline)).toThrow(
            ReservationStatusNotValidForCancelationError,
          )
        },
      )

      it(`should throw CancellationDeadlinePassedError less than ${CANCELLATION_DEADLINE_IN_HOURS} hours before it starts`, () => {
        const reservation = buildActiveReservation()
        expect(() => reservation.ensureCanBeCancelled(afterDeadline)).toThrow(
          new CancellationDeadlinePassedError(
            afterDeadline,
            deadline,
            CANCELLATION_DEADLINE_IN_HOURS,
          ),
        )
      })

      it('should throw NothingChargedToRefundError for a reservation with nothing charged', () => {
        const reservation = buildReservation({
          status: ReservationStatus.ACTIVE,
          day: '2026-12-10',
          start: '10:00',
        })
          .withPayment({ amount: 0, status: PaymentStatus.COMPLETED })
          .build()

        expect(() => reservation.ensureCanBeCancelled(deadline)).toThrow(
          NothingChargedToRefundError,
        )
      })
    })

    it('should cancel an active reservation and request the refund of its payment', () => {
      const reservation = buildActiveReservation()
      const gatewayRefundId = getGatewayRefundId()

      reservation.cancel(deadline, gatewayRefundId)

      expect(reservation.status).toBe(ReservationStatus.CANCELLED)
      expect(reservation.payment.status).toBe(PaymentStatus.REFUND_REQUESTED)
      expect(reservation.payment.gatewayRefundId).toBe(gatewayRefundId)
    })

    it('should leave a cancelled reservation and its payment unchanged', () => {
      const gatewayRefundId = getGatewayRefundId()
      const reservation = buildReservation({
        status: ReservationStatus.CANCELLED,
      })
        .withPayment({
          status: PaymentStatus.REFUND_REQUESTED,
          gatewayRefundId,
        })
        .build()

      reservation.cancel(afterDeadline, getGatewayRefundId())

      expect(reservation.status).toBe(ReservationStatus.CANCELLED)
      expect(reservation.payment.status).toBe(PaymentStatus.REFUND_REQUESTED)
      expect(reservation.payment.gatewayRefundId).toBe(gatewayRefundId)
    })

    it('should not cancel a reservation whose cancellation deadline has passed', () => {
      const reservation = buildActiveReservation()

      expect(() =>
        reservation.cancel(afterDeadline, getGatewayRefundId()),
      ).toThrow(CancellationDeadlinePassedError)
      expect(reservation.status).toBe(ReservationStatus.ACTIVE)
      expect(reservation.payment.status).toBe(PaymentStatus.COMPLETED)
      expect(reservation.payment.gatewayRefundId).toBeNull()
    })

    it.each([
      ReservationStatus.PENDING,
      ReservationStatus.EXPIRED,
      ReservationStatus.COMPLETED,
    ])('should not cancel a reservation in status %s', (status) => {
      const reservation = buildActiveReservation(status)

      expect(() => reservation.cancel(deadline, getGatewayRefundId())).toThrow(
        ReservationStatusNotValidForCancelationError,
      )
      expect(reservation.status).toBe(status)
      expect(reservation.payment.status).toBe(PaymentStatus.COMPLETED)
    })
  })

  describe('when confirming the refund of a reservation', () => {
    it('should confirm the refund of its payment', () => {
      const reservation = buildReservation({
        status: ReservationStatus.CANCELLED,
      })
        .withPayment({
          status: PaymentStatus.REFUND_REQUESTED,
          gatewayRefundId: getGatewayRefundId(),
        })
        .build()

      reservation.confirmRefund()

      expect(reservation.status).toBe(ReservationStatus.CANCELLED)
      expect(reservation.payment.status).toBe(PaymentStatus.REFUND_CONFIRMED)
    })
  })
})
