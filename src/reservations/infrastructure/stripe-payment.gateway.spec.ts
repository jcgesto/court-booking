import { faker } from '@faker-js/faker'
import { createMock } from '@golevelup/ts-vitest'
import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import Stripe from 'stripe'
import { StripePaymentGateway } from './stripe-payment.gateway.js'
import { InvalidWebhookSignatureError } from '../application/errors/invalid-webhook-signature.error.js'
import { InboundPaymentEventType } from '../application/ports/inbound-payment-event.type.js'
import { newUuid } from '../../shared/domain/uuid.type.js'
import type { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'
import { testEnvironmentVariables } from '../../../test/test-environment.js'
import {
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../testing/payment.fixtures.js'
import { GatewayRefundStatus } from '../application/ports/gateway-refund-status.enum.js'
import {
  GetClubSettingsQuery,
  type GetClubSettingsQueryResult,
} from '../application/ports/get-club-settings.query.js'
import { CancellationRequester } from '../application/use-cases/cancellation-requester.enum.js'

// Signing and verifying a webhook is a local HMAC: these tests need no network.
describe('StripePaymentGateway', () => {
  // The gateway reads the variables the Vitest config sets for every test.
  const webhookSecret = testEnvironmentVariables.STRIPE_WEBHOOK_SECRET
  const stripe = new Stripe(testEnvironmentVariables.STRIPE_SECRET_KEY)
  const getClubSettingsQuery = createMock<GetClubSettingsQuery>()
  const clubSettings: GetClubSettingsQueryResult = {
    timeZone: 'Europe/Madrid',
    currency: 'EUR',
    locale: 'en-GB',
    cancellationDeadlineInHours: {
      [CancellationRequester.CUSTOMER]: 24,
      [CancellationRequester.CLUB]: 0,
    },
    emailSender: 'Club Example <club@club.example>',
    frontendBaseUrl: 'https://club.example',
    payments: {
      accountId: 'acct_club_made_up',
      taxRateId: 'txr_club_made_up',
    },
  }
  let sut: StripePaymentGateway

  beforeAll(async () => {
    const testingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [
        StripePaymentGateway,
        {
          provide: GetClubSettingsQuery,
          useValue: getClubSettingsQuery,
        },
      ],
    }).compile()

    sut = testingModule.get(StripePaymentGateway)
  })

  beforeEach(() => {
    getClubSettingsQuery.execute.mockResolvedValue(clubSettings)
  })

  const clubRequestOptions = { stripeAccount: clubSettings.payments.accountId }

  describe('createPayment', () => {
    const mockCreatedSession = () =>
      vi.spyOn(sut['stripe'].checkout.sessions, 'create').mockResolvedValue({
        id: `cs_test_${faker.string.alphanumeric(24)}`,
        url: 'https://checkout.stripe.example/session',
      } as unknown as Stripe.Response<Stripe.Checkout.Session>)

    const createPayment = () =>
      sut.createPayment({
        amountInCents: 1500,
        reservationUuid: newUuid<ReservationUuid>(),
        paymentUuid: newUuid(),
        productName: 'Reservation Central court',
        callbackUrl: 'https://club.example/reservation/r/success',
      })

    it('should create the checkout session on the club\'s account', async () => {
      const create = mockCreatedSession()

      await createPayment()

      const [, requestOptions] = create.mock.calls[0]
      expect(requestOptions).toMatchObject(clubRequestOptions)
    })

    it('should create the checkout session in the club\'s currency and with its VAT rate', async () => {
      const create = mockCreatedSession()

      await createPayment()

      const [sessionParams] = create.mock.calls[0]
      expect(sessionParams?.line_items).toEqual([
        expect.objectContaining({
          price_data: expect.objectContaining({
            currency: clubSettings.currency,
          }),
          tax_rates: [clubSettings.payments.taxRateId],
        }),
      ])
    })
  })

  describe('expireCheckout', () => {
    it('should expire the checkout session on the club\'s account', async () => {
      const checkoutId = `cs_test_${faker.string.alphanumeric(24)}`
      const expire = vi.spyOn(sut['stripe'].checkout.sessions, 'expire').mockResolvedValue({} as Stripe.Response<Stripe.Checkout.Session>)

      await sut.expireCheckout(checkoutId)

      expect(expire).toHaveBeenCalledExactlyOnceWith(checkoutId, {}, clubRequestOptions)
    })

    it('should read the checkout session on the club\'s account when Stripe refuses to expire it', async () => {
      const checkoutId = `cs_test_${faker.string.alphanumeric(24)}`
      vi.spyOn(sut['stripe'].checkout.sessions, 'expire').mockRejectedValue(
        new Stripe.errors.StripeInvalidRequestError({
          type: 'invalid_request_error',
          message: 'Only open sessions can be expired.',
        }),
      )
      const retrieve = vi.spyOn(sut['stripe'].checkout.sessions, 'retrieve').mockResolvedValue({ status: 'expired' } as Stripe.Response<Stripe.Checkout.Session>)

      await sut.expireCheckout(checkoutId)

      expect(retrieve).toHaveBeenCalledExactlyOnceWith(checkoutId, {}, clubRequestOptions)
    })
  })

  describe('createRefund', () => {
    it('should create the refund on the club\'s account', async () => {
      const create = vi.spyOn(sut['stripe'].refunds, 'create').mockResolvedValue({
        id: getGatewayRefundId(),
        status: 'succeeded',
      } as Stripe.Response<Stripe.Refund>)

      await sut.createRefund({
        gatewayPaymentId: getGatewayPaymentId(),
        reservationUuid: newUuid<ReservationUuid>(),
        paymentUuid: newUuid(),
      })

      const [, requestOptions] = create.mock.calls[0]
      expect(requestOptions).toMatchObject(clubRequestOptions)
    })
  })

  const buildEventPayload = ({
    type = 'checkout.session.completed',
    paymentStatus = 'paid',
    metadata = { bookingId: newUuid<ReservationUuid>() },
    paymentIntent = getGatewayPaymentId(),
  }: {
    type?: string
    paymentStatus?: string
    metadata?: Record<string, string>
    paymentIntent?: string | null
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
          payment_intent: paymentIntent,
          metadata,
        },
      },
    })

  const sign = (
    payload: string,
    secret: string = webhookSecret,
    timestamp?: number,
  ) => stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
    timestamp,
  })

  describe('parseIncomingWebhookEvent', () => {
    it('should return a completed payment with the reservation uuid and the gateway payment id for a paid checkout session', () => {
      const reservationUuid = newUuid<ReservationUuid>()
      const gatewayPaymentId = getGatewayPaymentId()
      const payload = buildEventPayload({
        metadata: { bookingId: reservationUuid },
        paymentIntent: gatewayPaymentId,
      })

      const event = sut.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid,
        gatewayPaymentId,
      })
    })

    it('should return a completed payment without a gateway payment id for a paid checkout session without a payment intent', () => {
      const reservationUuid = newUuid<ReservationUuid>()
      const payload = buildEventPayload({
        metadata: { bookingId: reservationUuid },
        paymentIntent: null,
      })

      const event = sut.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({
        action: InboundPaymentEventType.PAYMENT_COMPLETE,
        reservationUuid,
        gatewayPaymentId: null,
      })
    })

    it('should ignore a completed checkout session that is not paid', () => {
      const payload = buildEventPayload({ paymentStatus: 'unpaid' })

      const event = sut.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should ignore an event type other than checkout.session.completed', () => {
      const payload = buildEventPayload({ type: 'payment_intent.succeeded' })

      const event = sut.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should ignore a paid checkout session without bookingId in its metadata', () => {
      const payload = buildEventPayload({ metadata: {} })

      const event = sut.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should ignore a paid checkout session whose bookingId is not a uuid', () => {
      const payload = buildEventPayload({
        metadata: { bookingId: 'not-a-uuid' },
      })

      const event = sut.parseIncomingWebhookEvent(
        Buffer.from(payload),
        sign(payload),
      )

      expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
    })

    it('should throw InvalidWebhookSignatureError for an event signed with another secret', () => {
      const payload = buildEventPayload()
      const signature = sign(payload, `whsec_${faker.string.alphanumeric(32)}`)

      expect(() =>
        sut.parseIncomingWebhookEvent(Buffer.from(payload), signature)).toThrow(InvalidWebhookSignatureError)
    })

    it('should throw InvalidWebhookSignatureError for a body changed after it was signed', () => {
      const signedPayload = buildEventPayload()
      const changedPayload = buildEventPayload()

      expect(() =>
        sut.parseIncomingWebhookEvent(
          Buffer.from(changedPayload),
          sign(signedPayload),
        )).toThrow(InvalidWebhookSignatureError)
    })

    it('should throw InvalidWebhookSignatureError for a signature older than 5 minutes', () => {
      const payload = buildEventPayload()
      const sixMinutesAgo = Math.floor(Date.now() / 1000) - 6 * 60

      expect(() =>
        sut.parseIncomingWebhookEvent(
          Buffer.from(payload),
          sign(payload, webhookSecret, sixMinutesAgo),
        )).toThrow(InvalidWebhookSignatureError)
    })

    describe('for a refund event', () => {
      const buildRefundEventPayload = ({
        type,
        refundId = getGatewayRefundId(),
        paymentIntent = getGatewayPaymentId(),
      }: {
        type: string
        refundId?: string
        paymentIntent?: string | null
      }): string =>
        JSON.stringify({
          id: `evt_${faker.string.alphanumeric(24)}`,
          object: 'event',
          type,
          data: {
            object: {
              id: refundId,
              object: 'refund',
              status: 'succeeded',
              payment_intent: paymentIntent,
              metadata: {},
            },
          },
        })

      it.each(['refund.created', 'refund.updated', 'refund.failed'])(
        'should return a refund update with the gateway payment id and the refund id for a %s event',
        (type) => {
          const refundId = getGatewayRefundId()
          const gatewayPaymentId = getGatewayPaymentId()
          const payload = buildRefundEventPayload({
            type,
            refundId,
            paymentIntent: gatewayPaymentId,
          })

          const event = sut.parseIncomingWebhookEvent(
            Buffer.from(payload),
            sign(payload),
          )

          expect(event).toEqual({
            action: InboundPaymentEventType.REFUND_UPDATED,
            gatewayPaymentId,
            refundId,
          })
        },
      )

      it('should ignore a refund event without a payment intent', () => {
        const payload = buildRefundEventPayload({
          type: 'refund.created',
          paymentIntent: null,
        })

        const event = sut.parseIncomingWebhookEvent(
          Buffer.from(payload),
          sign(payload),
        )

        expect(event).toEqual({ action: InboundPaymentEventType.IGNORE })
      })
    })
  })

  describe('getRefund', () => {
    const mockRetrievedRefund = ({
      id = getGatewayRefundId(),
      status = 'succeeded',
    }: {
      id?: string
      status?: string | null
    } = {}) =>
      vi.spyOn(sut['stripe'].refunds, 'retrieve').mockResolvedValue({
        id,
        object: 'refund',
        status,
        payment_intent: getGatewayPaymentId(),
      } as unknown as Stripe.Response<Stripe.Refund>)

    it('should retrieve the refund with its id and its status on the club\'s account', async () => {
      const refundId = getGatewayRefundId()
      const retrieve = mockRetrievedRefund({ id: refundId })

      const refund = await sut.getRefund(refundId)

      expect(retrieve).toHaveBeenCalledExactlyOnceWith(refundId, {}, clubRequestOptions)
      expect(refund).toEqual({
        refundId,
        status: GatewayRefundStatus.SUCCEEDED,
      })
    })

    it.each([
      ['pending', GatewayRefundStatus.PENDING],
      ['succeeded', GatewayRefundStatus.SUCCEEDED],
      ['failed', GatewayRefundStatus.FAILED],
      ['canceled', null],
      ['requires_action', null],
    ])(
      'should translate the Stripe status %s into %s',
      async (status, expected) => {
        mockRetrievedRefund({ status })

        const refund = await sut.getRefund(getGatewayRefundId())

        expect(refund.status).toBe(expected)
      },
    )
  })
})
