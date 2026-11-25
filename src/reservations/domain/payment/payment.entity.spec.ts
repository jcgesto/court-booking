import { faker } from '@faker-js/faker'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import {
  getCheckoutId,
  getGatewayPaymentId,
} from '../../testing/payment.fixtures.js'
import { InvalidStatusForExpirationError } from './invalid-status-for-expiration.error.js'
import { InvalidStatusForCompletionError } from './invalid-status-for-completion.error.js'
import { NegativeAmountError } from './negative-amount.error.js'
import { Payment } from './payment.entity.js'
import { PaymentStatus } from './payment-status.enum.js'
import { PaymentUuid } from './payment-uuid.type.js'
import { CheckoutAlreadyAssignedError } from './checkout-already-assigned.error.js'
import { PaymentNotRegisteredError } from './payment-not-registered.error.js'

describe('Payment', () => {
  describe('when creating a payment', () => {
    it('should create a registered payment without a checkout id', () => {
      const amount = faker.number.int({ min: 1, max: 50000 })

      const payment = Payment.create(amount)

      expect(payment.uuid).toBeDefined()
      expect(payment.amount).toBe(amount)
      expect(payment.status).toBe(PaymentStatus.REGISTERED)
      expect(payment.checkoutId).toBeNull()
      expect(payment.gatewayPaymentId).toBeNull()
    })

    // A discount or coupon, not modelled yet, may cover the whole price.
    it('should accept a payment of 0', () => {
      const payment = Payment.create(0)

      expect(payment.amount).toBe(0)
    })

    it('should reject a negative amount', () => {
      expect(() => Payment.create(-1)).toThrow(NegativeAmountError)
    })
  })

  describe('when restoring a payment', () => {
    it('should keep the stored uuid, amount, status, checkout id and gateway payment id', () => {
      const uuid = newUuid<PaymentUuid>()
      const amount = faker.number.int({ min: 1, max: 50000 })
      const status = faker.helpers.enumValue(PaymentStatus)
      const checkoutId = getCheckoutId()
      const gatewayPaymentId = getGatewayPaymentId()

      const payment = Payment.restore(
        uuid,
        amount,
        status,
        checkoutId,
        gatewayPaymentId,
      )

      expect(payment.uuid).toBe(uuid)
      expect(payment.amount).toBe(amount)
      expect(payment.status).toBe(status)
      expect(payment.checkoutId).toBe(checkoutId)
      expect(payment.gatewayPaymentId).toBe(gatewayPaymentId)
    })

    it('should reject a negative amount', () => {
      expect(() =>
        Payment.restore(
          newUuid<PaymentUuid>(),
          -1,
          PaymentStatus.REGISTERED,
          null,
          null,
        ),
      ).toThrow(NegativeAmountError)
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
      PaymentStatus.EXPIRED,
    ])('should reject a payment in status %s', (status) => {
      const payment = buildPayment({ status }).build()

      expect(() => payment.expire()).toThrow(InvalidStatusForExpirationError)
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
})
