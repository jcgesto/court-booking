import { faker } from '@faker-js/faker'
import { newUuid } from '../../shared/domain/uuid.type.js'
import { Payment } from '../domain/payment/payment.entity.js'
import { PaymentStatus } from '../domain/payment/payment-status.enum.js'
import { PaymentUuid } from '../domain/payment/payment-uuid.type.js'

/** A new payment; the amount is random if not given. */
export const getPayment = ({
  amount = faker.number.int({ min: 1, max: 50000 }),
}: Partial<{ amount: number }> = {}): Payment => Payment.create(amount)

/** A made-up id with the shape of a Stripe Checkout Session id. */
export const getCheckoutId = (): string =>
  `cs_test_${faker.string.alphanumeric(24)}`

type PaymentWithStatusOptions = {
  status: PaymentStatus
} & Partial<{
  checkoutId: string | null
}>

/** A stored payment in the given status, without a checkout id if not given. */
export const getPaymentWithStatus = ({
  status,
  checkoutId = null,
}: PaymentWithStatusOptions): Payment =>
  Payment.restore(
    newUuid<PaymentUuid>(),
    faker.number.int({ min: 1, max: 50000 }),
    status,
    checkoutId,
  )
