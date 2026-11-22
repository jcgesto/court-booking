import { faker } from '@faker-js/faker'

/** A made-up id with the shape of a Stripe Checkout Session id. */
export const getCheckoutId = (): string =>
  `cs_test_${faker.string.alphanumeric(24)}`
