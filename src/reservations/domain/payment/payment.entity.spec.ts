import { faker } from '@faker-js/faker'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import {
  getCheckoutId,
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'
import { InvalidStatusForExpirationError } from './invalid-status-for-expiration.error.js'
import { InvalidStatusForCompletionError } from './invalid-status-for-completion.error.js'
import { NegativeAmountError } from './negative-amount.error.js'
import { Payment } from './payment.entity.js'
import { PaymentChannel } from '../shared/payment-channel.enum.js'
import { PaymentStatus } from './payment-status.enum.js'
import { PaymentUuid } from './payment-uuid.type.js'
import { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import { CheckoutAlreadyAssignedError } from './checkout-already-assigned.error.js'
import { PaymentNotRegisteredError } from './payment-not-registered.error.js'
import { InvalidStatusForRefundRequestError } from './invalid-status-for-refund-request.error.js'
import { InvalidStatusForRefundConfirmationError } from './invalid-status-for-refund-confirmation.error.js'
import { InvalidStatusForRefundFailureError } from './invalid-status-for-refund-failure.error.js'
import { NothingChargedToRefundError } from './nothing-charged-to-refund.error.js'

describe('Payment', () => {
  describe('when creating a payment', () => {
    it('should create a registered payment of its reservation without a checkout id', () => {
      const reservationUuid = newUuid<ReservationUuid>()
      const amount = faker.number.int({
        min: 1,
        max: 50000,
      })

      const payment = Payment.create(reservationUuid, amount, PaymentChannel.ONLINE)

      expect(payment.uuid).toBeDefined()
      expect(payment.reservationUuid).toBe(reservationUuid)
      expect(payment.amount).toBe(amount)
      expect(payment.channel).toBe(PaymentChannel.ONLINE)
      expect(payment.status).toBe(PaymentStatus.REGISTERED)
      expect(payment.checkoutId).toBeNull()
      expect(payment.gatewayPaymentId).toBeNull()
      expect(payment.gatewayRefundId).toBeNull()
    })

    it('should create a completed payment without gateway ids when it is paid at the desk', () => {
      const reservationUuid = newUuid<ReservationUuid>()
      const amount = faker.number.int({
        min: 1,
        max: 50000,
      })

      const payment = Payment.create(
        reservationUuid,
        amount,
        PaymentChannel.DESK,
      )

      expect(payment.reservationUuid).toBe(reservationUuid)
      expect(payment.amount).toBe(amount)
      expect(payment.channel).toBe(PaymentChannel.DESK)
      expect(payment.status).toBe(PaymentStatus.COMPLETED)
      expect(payment.checkoutId).toBeNull()
      expect(payment.gatewayPaymentId).toBeNull()
      expect(payment.gatewayRefundId).toBeNull()
    })

    it('should accept a payment of 0 at the desk', () => {
      const payment = Payment.create(
        newUuid<ReservationUuid>(),
        0,
        PaymentChannel.DESK,
      )

      expect(payment.amount).toBe(0)
    })

    it('should reject a negative amount at the desk', () => {
      expect(() =>
        Payment.create(
          newUuid<ReservationUuid>(),
          -1,
          PaymentChannel.DESK,
        )).toThrow(NegativeAmountError)
    })

    // A discount or coupon, not modelled yet, may cover the whole price.
    it('should accept a payment of 0', () => {
      const payment = Payment.create(
        newUuid<ReservationUuid>(),
        0,
        PaymentChannel.ONLINE,
      )

      expect(payment.amount).toBe(0)
    })

    it('should reject a negative amount', () => {
      expect(() => Payment.create(
        newUuid<ReservationUuid>(),
        -1,
        PaymentChannel.ONLINE,
      )).toThrow(
        NegativeAmountError,
      )
    })
  })

  describe('when restoring a payment', () => {
    it('should keep the value of the stored properties', () => {
      const uuid = newUuid<PaymentUuid>()
      const reservationUuid = newUuid<ReservationUuid>()
      const amount = faker.number.int({
        min: 1,
        max: 50000,
      })
      const channel = faker.helpers.enumValue(PaymentChannel)
      const status = faker.helpers.enumValue(PaymentStatus)
      const checkoutId = getCheckoutId()
      const gatewayPaymentId = getGatewayPaymentId()
      const gatewayRefundId = getGatewayRefundId()

      const payment = Payment.restore(
        uuid,
        reservationUuid,
        amount,
        channel,
        status,
        checkoutId,
        gatewayPaymentId,
        gatewayRefundId,
      )

      expect(payment.uuid).toBe(uuid)
      expect(payment.reservationUuid).toBe(reservationUuid)
      expect(payment.amount).toBe(amount)
      expect(payment.channel).toBe(channel)
      expect(payment.status).toBe(status)
      expect(payment.checkoutId).toBe(checkoutId)
      expect(payment.gatewayPaymentId).toBe(gatewayPaymentId)
      expect(payment.gatewayRefundId).toBe(gatewayRefundId)
    })

    it('should reject a negative amount', () => {
      expect(() =>
        Payment.restore(
          newUuid<PaymentUuid>(),
          newUuid<ReservationUuid>(),
          -1,
          PaymentChannel.ONLINE,
          PaymentStatus.REGISTERED,
          null,
          null,
          null,
        )).toThrow(NegativeAmountError)
    })
  })

  describe('when assigning a checkout id', () => {
    it('should keep the checkout id of a registered payment', () => {
      const payment = buildPayment().build()
      const checkoutId = getCheckoutId()

      payment.assignCheckoutId(checkoutId)

      expect(payment.checkoutId).toBe(checkoutId)
    })

    it('should reject a payment that already has a checkout id', () => {
      const checkoutId = getCheckoutId()
      const payment = buildPayment({ checkoutId }).build()

      expect(() => payment.assignCheckoutId(getCheckoutId())).toThrow(
        CheckoutAlreadyAssignedError,
      )
      expect(payment.checkoutId).toBe(checkoutId)
    })

    it.each([
      PaymentStatus.COMPLETED,
      PaymentStatus.REFUND_REQUESTED,
      PaymentStatus.REFUND_CONFIRMED,
      PaymentStatus.REFUND_FAILED,
      PaymentStatus.EXPIRED,
    ])('should reject a payment in status %s', (status) => {
      const payment = buildPayment({ status }).build()

      expect(() => payment.assignCheckoutId(getCheckoutId())).toThrow(
        PaymentNotRegisteredError,
      )
      expect(payment.checkoutId).toBeNull()
    })
  })

  describe('when expiring a payment', () => {
    it('should expire a registered payment', () => {
      const payment = buildPayment().build()

      payment.expire()

      expect(payment.status).toBe(PaymentStatus.EXPIRED)
    })

    it.each([
      PaymentStatus.COMPLETED,
      PaymentStatus.REFUND_REQUESTED,
      PaymentStatus.REFUND_CONFIRMED,
      PaymentStatus.REFUND_FAILED,
      PaymentStatus.EXPIRED,
    ])('should reject a payment in status %s', (status) => {
      const payment = buildPayment({ status }).build()

      expect(() => payment.expire()).toThrow(
        new InvalidStatusForExpirationError(status),
      )
      expect(payment.status).toBe(status)
    })
  })

  describe('when completing a payment', () => {
    it('should complete a registered payment and keep its gateway payment id', () => {
      const payment = buildPayment().build()
      const gatewayPaymentId = getGatewayPaymentId()

      payment.complete(gatewayPaymentId)

      expect(payment.status).toBe(PaymentStatus.COMPLETED)
      expect(payment.gatewayPaymentId).toBe(gatewayPaymentId)
    })

    it('should complete a registered payment without a gateway payment id when nothing was charged', () => {
      const payment = buildPayment({ amount: 0 }).build()

      payment.complete(null)

      expect(payment.status).toBe(PaymentStatus.COMPLETED)
      expect(payment.gatewayPaymentId).toBeNull()
    })

    it('should leave a completed payment and its gateway payment id unchanged', () => {
      const gatewayPaymentId = getGatewayPaymentId()
      const payment = buildPayment({
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId,
      }).build()

      payment.complete(getGatewayPaymentId())

      expect(payment.status).toBe(PaymentStatus.COMPLETED)
      expect(payment.gatewayPaymentId).toBe(gatewayPaymentId)
    })

    it.each([
      PaymentStatus.REFUND_REQUESTED,
      PaymentStatus.REFUND_CONFIRMED,
      PaymentStatus.REFUND_FAILED,
      PaymentStatus.EXPIRED,
    ])(
      'should throw InvalidStatusForCompletionError for a payment in status %s',
      (status) => {
        const payment = buildPayment({ status }).build()

        expect(() => payment.complete(getGatewayPaymentId())).toThrow(
          InvalidStatusForCompletionError,
        )
        expect(payment.status).toBe(status)
        expect(payment.gatewayPaymentId).toBeNull()
      },
    )
  })

  describe('when checking whether it is refunded at the desk', () => {
    it('should be refunded at the desk for a payment made at the desk', () => {
      const payment = buildPayment({
        channel: PaymentChannel.DESK,
        status: PaymentStatus.COMPLETED,
      }).build()

      expect(payment.isRefundedAtDesk()).toBe(true)
    })

    it('should not be refunded at the desk for a payment made online', () => {
      const payment = buildPayment({
        channel: PaymentChannel.ONLINE,
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId: getGatewayPaymentId(),
      }).build()

      expect(payment.isRefundedAtDesk()).toBe(false)
    })
  })

  describe('when checking whether a refund can be requested', () => {
    it('should accept a completed payment with a gateway payment id without changing it', () => {
      const payment = buildPayment({
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId: getGatewayPaymentId(),
      }).build()

      expect(() => payment.ensureRefundCanBeRequested()).not.toThrow()
      expect(payment.status).toBe(PaymentStatus.COMPLETED)
    })

    it('should throw NothingChargedToRefundError for a completed payment without a gateway payment id', () => {
      const payment = buildPayment({
        amount: 0,
        status: PaymentStatus.COMPLETED,
      }).build()

      expect(() => payment.ensureRefundCanBeRequested()).toThrow(
        NothingChargedToRefundError,
      )
    })

    it.each([
      PaymentStatus.REGISTERED,
      PaymentStatus.REFUND_REQUESTED,
      PaymentStatus.REFUND_CONFIRMED,
      PaymentStatus.REFUND_FAILED,
      PaymentStatus.EXPIRED,
    ])(
      'should throw InvalidStatusForRefundRequestError for a payment in status %s',
      (status) => {
        const payment = buildPayment({ status }).build()

        expect(() => payment.ensureRefundCanBeRequested()).toThrow(
          InvalidStatusForRefundRequestError,
        )
      },
    )
  })

  describe('when requesting a refund', () => {
    it('should mark a completed payment as refund requested and keep its gateway refund id', () => {
      const payment = buildPayment({
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId: getGatewayPaymentId(),
      }).build()
      const gatewayRefundId = getGatewayRefundId()

      payment.requestRefund(gatewayRefundId)

      expect(payment.status).toBe(PaymentStatus.REFUND_REQUESTED)
      expect(payment.gatewayRefundId).toBe(gatewayRefundId)
    })

    it('should throw NothingChargedToRefundError for a completed payment without a gateway payment id', () => {
      const payment = buildPayment({
        amount: 0,
        status: PaymentStatus.COMPLETED,
      }).build()

      expect(() => payment.requestRefund(getGatewayRefundId())).toThrow(
        NothingChargedToRefundError,
      )
      expect(payment.status).toBe(PaymentStatus.COMPLETED)
      expect(payment.gatewayRefundId).toBeNull()
    })

    it.each([
      PaymentStatus.REGISTERED,
      PaymentStatus.REFUND_REQUESTED,
      PaymentStatus.REFUND_CONFIRMED,
      PaymentStatus.REFUND_FAILED,
      PaymentStatus.EXPIRED,
    ])(
      'should throw InvalidStatusForRefundRequestError for a payment in status %s',
      (status) => {
        const payment = buildPayment({ status }).build()

        expect(() => payment.requestRefund(getGatewayRefundId())).toThrow(
          InvalidStatusForRefundRequestError,
        )
        expect(payment.status).toBe(status)
        expect(payment.gatewayRefundId).toBeNull()
      },
    )
  })

  describe('when confirming a refund', () => {
    it('should mark a payment with a requested refund as refund confirmed and keep its gateway refund id', () => {
      const gatewayRefundId = getGatewayRefundId()
      const payment = buildPayment({
        status: PaymentStatus.REFUND_REQUESTED,
        gatewayRefundId,
      }).build()

      payment.confirmRefund()

      expect(payment.status).toBe(PaymentStatus.REFUND_CONFIRMED)
      expect(payment.gatewayRefundId).toBe(gatewayRefundId)
    })

    it('should leave a payment with a confirmed refund unchanged', () => {
      const payment = buildPayment({
        status: PaymentStatus.REFUND_CONFIRMED,
      }).build()

      payment.confirmRefund()

      expect(payment.status).toBe(PaymentStatus.REFUND_CONFIRMED)
    })

    it('should leave a payment with a failed refund unchanged', () => {
      const payment = buildPayment({
        status: PaymentStatus.REFUND_FAILED,
      }).build()

      payment.confirmRefund()

      expect(payment.status).toBe(PaymentStatus.REFUND_FAILED)
    })

    it.each([
      PaymentStatus.REGISTERED,
      PaymentStatus.COMPLETED,
      PaymentStatus.EXPIRED,
    ])(
      'should throw InvalidStatusForRefundConfirmationError for a payment in status %s',
      (status) => {
        const payment = buildPayment({ status }).build()

        expect(() => payment.confirmRefund()).toThrow(
          new InvalidStatusForRefundConfirmationError(status),
        )
        expect(payment.status).toBe(status)
      },
    )
  })

  describe('when a refund fails', () => {
    it.each([PaymentStatus.REFUND_REQUESTED, PaymentStatus.REFUND_CONFIRMED])(
      'should mark a payment in status %s as refund failed and keep its gateway refund id',
      (status) => {
        const gatewayRefundId = getGatewayRefundId()
        const payment = buildPayment({
          status,
          gatewayRefundId,
        }).build()

        payment.failRefund()

        expect(payment.status).toBe(PaymentStatus.REFUND_FAILED)
        expect(payment.gatewayRefundId).toBe(gatewayRefundId)
      },
    )

    it('should leave a payment with a failed refund unchanged', () => {
      const payment = buildPayment({
        status: PaymentStatus.REFUND_FAILED,
      }).build()

      payment.failRefund()

      expect(payment.status).toBe(PaymentStatus.REFUND_FAILED)
    })

    it.each([
      PaymentStatus.REGISTERED,
      PaymentStatus.COMPLETED,
      PaymentStatus.EXPIRED,
    ])(
      'should throw InvalidStatusForRefundFailureError for a payment in status %s',
      (status) => {
        const payment = buildPayment({ status }).build()

        expect(() => payment.failRefund()).toThrow(
          InvalidStatusForRefundFailureError,
        )
        expect(payment.status).toBe(status)
      },
    )
  })
})
