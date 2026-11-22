import {
  getCheckoutId,
  getPayment,
  getPaymentWithStatus,
} from '../../testing/payment.fixtures.js'
import { PaymentStatus } from './payment-status.enum.js'
import { CheckoutAlreadyAssignedError } from './checkout-already-assigned.error.js'
import { PaymentNotRegisteredError } from './payment-not-registered.error.js'

describe('Payment', () => {
  describe('when assigning a checkout id', () => {
    it('should keep the checkout id of a registered payment', () => {
      const payment = getPayment()
      const checkoutId = getCheckoutId()

      payment.assignCheckoutId(checkoutId)

      expect(payment.checkoutId).toBe(checkoutId)
    })

    it('should reject a payment that already has a checkout id', () => {
      const checkoutId = getCheckoutId()
      const payment = getPaymentWithStatus({
        status: PaymentStatus.REGISTERED,
        checkoutId,
      })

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
      const payment = getPaymentWithStatus({ status })

      expect(() => payment.assignCheckoutId(getCheckoutId())).toThrow(
        PaymentNotRegisteredError,
      )
      expect(payment.checkoutId).toBeNull()
    })
  })
})
