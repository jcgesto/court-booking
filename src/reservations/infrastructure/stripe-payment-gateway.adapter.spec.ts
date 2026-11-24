import { faker } from '@faker-js/faker'
import { createMock } from '@golevelup/ts-vitest'
import { ConfigService } from '@nestjs/config'
import Stripe from 'stripe'
import { StripePaymentGatewayAdapter } from './stripe-payment-gateway.adapter.js'
import { InvalidWebhookSignatureError } from '../application/errors/invalid-webhook-signature.error.js'
import { InboundPaymentEventType } from '../application/ports/inbound-payment-event.js'
import { newUuid } from '../../shared/domain/uuid.type.js'
import type { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'

// Signing and verifying a webhook is a local HMAC: these tests need no network.
describe('StripePaymentGatewayAdapter', () => {
  const webhookSecret = `whsec_${faker.string.alphanumeric(32)}`
  const stripe = new Stripe(`sk_test_${faker.string.alphanumeric(24)}`)
  let adapter: StripePaymentGatewayAdapter

  beforeAll(() => {
    const configValues: Record<string, string> = {
      STRIPE_SECRET_KEY: `sk_test_${faker.string.alphanumeric(24)}`,
      STRIPE_WEBHOOK_SECRET: webhookSecret,
    }
    const config = createMock<ConfigService>({
      getOrThrow: (key: string) => configValues[key],
    })

    adapter = new StripePaymentGatewayAdapter(config)
  })

  const buildEventPayload = ({
    type = 'checkout.session.completed',
    paymentStatus = 'paid',
    metadata = { bookingId: newUuid<ReservationUuid>() },
  }: {
    type?: string
    paymentStatus?: string
    metadata?: Record<string, string>
  } = {}): string =>
    JSON.stringify({
      id: `evt_${faker.string.alphanumeric(24)}`,
      object: 'event',
      type,
      data: {
        object: {
          id: `cs_test_${faker.string.alphanumeric(24)}`,
          object: 'checkout.session',
          payment_status: paymentStatus,
          metadata,
        },
      },
    })

  const sign = (payload: string, secret = webhookSecret, timestamp?: number) =>
    stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp })

  describe('parseIncomingWebhookEvent', () => {
    it('should return a completed payment with the reservation uuid for a paid checkout session', () => {
      const reservationUuid = newUuid<ReservationUuid>()
      const payload = buildEventPayload({
        metadata: { bookingId: reservationUuid },
      })

      const event = adapter.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid,
      })
    })

    it('should ignore a completed checkout session that is not paid', () => {
      const payload = buildEventPayload({ paymentStatus: 'unpaid' })

      const event = adapter.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should ignore an event type other than checkout.session.completed', () => {
      const payload = buildEventPayload({ type: 'payment_intent.succeeded' })

      const event = adapter.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should ignore a paid checkout session without bookingId in its metadata', () => {
      const payload = buildEventPayload({ metadata: {} })

      const event = adapter.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should ignore a paid checkout session whose bookingId is not a uuid', () => {
      const payload = buildEventPayload({
        metadata: { bookingId: 'not-a-uuid' },
      })

      const event = adapter.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should throw InvalidWebhookSignatureError for an event signed with another secret', () => {
      const payload = buildEventPayload()
      const signature = sign(payload, `whsec_${faker.string.alphanumeric(32)}`)

      expect(() =>
        adapter.parseIncomingWebhookEvent(Buffer.from(payload), signature),
      ).toThrow(InvalidWebhookSignatureError)
    })

    it('should throw InvalidWebhookSignatureError for a body changed after it was signed', () => {
      const signedPayload = buildEventPayload()
      const changedPayload = buildEventPayload()

      expect(() =>
        adapter.parseIncomingWebhookEvent(
          Buffer.from(changedPayload),
          sign(signedPayload),
        ),
      ).toThrow(InvalidWebhookSignatureError)
    })

    it('should throw InvalidWebhookSignatureError for a signature older than 5 minutes', () => {
      const payload = buildEventPayload()
      const sixMinutesAgo = Math.floor(Date.now() / 1000) - 6 * 60

      expect(() =>
        adapter.parseIncomingWebhookEvent(
          Buffer.from(payload),
          sign(payload, webhookSecret, sixMinutesAgo),
        ),
      ).toThrow(InvalidWebhookSignatureError)
    })
  })
})
