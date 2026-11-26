import { faker } from '@faker-js/faker'

/** A made-up id with the shape of a Stripe Checkout Session id. */
export const getCheckoutId = (): string =>
  `cs_test_${faker.string.alphanumeric(24)}`

/** A made-up id with the shape of a Stripe PaymentIntent id. */
export const getGatewayPaymentId = (): string =>
  `pi_${faker.string.alphanumeric(24)}`

/** A made-up id with the shape of a Stripe Refund id. */
export const getGatewayRefundId = (): string =>
  `re_${faker.string.alphanumeric(24)}`
