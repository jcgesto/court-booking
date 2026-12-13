import { faker } from '@faker-js/faker'
import Stripe from 'stripe'
import { testEnvironmentVariables } from '../../../test/test-environment.js'
import type { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'

const stripe = new Stripe(testEnvironmentVariables.STRIPE_SECRET_KEY)

/** The body of a `checkout.session.completed` event for a paid session. */
export const getPaidCheckoutSessionEventPayload = (
  reservationUuid: ReservationUuid,
  gatewayPaymentId: string,
): string =>
  JSON.stringify({
    id: `evt_${faker.string.alphanumeric(24)}`,
    object: 'event',
    type: 'checkout.session.completed',
    account: testEnvironmentVariables.STRIPE_CONNECTED_ACCOUNT_ID,
    data: {
      object: {
        id: `cs_test_${faker.string.alphanumeric(24)}`,
        object: 'checkout.session',
        payment_status: 'paid',
        payment_intent: gatewayPaymentId,
        metadata: { bookingId: reservationUuid },
      },
    },
  })

/** A `stripe-signature` header for the payload, signed locally with the test webhook secret. */
export const signStripeWebhook = (payload: string): string =>
  stripe.webhooks.generateTestHeaderString({
    payload,
    secret: testEnvironmentVariables.STRIPE_WEBHOOK_SECRET,
  })
