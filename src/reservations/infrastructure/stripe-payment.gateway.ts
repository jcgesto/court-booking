import {
  CreatePaymentParams,
  CreateRefundParams,
  PaymentGateway,
  RefundCreationResult,
  RefundCreationStatus,
} from '../application/ports/payment.gateway.js'
import { ConfigService } from '@nestjs/config'
import Stripe from 'stripe'
import { PaymentCreationResponse } from '../application/ports/payment-creation-response.type.js'
import { Injectable, Logger } from '@nestjs/common'
import { CheckoutExpirationResult } from '../application/ports/checkout-expiration-result.enum.js'
import { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'
import { parseUuid } from '../../shared/domain/uuid.type.js'
import { InvalidUuidError } from '../../shared/domain/invalid-uuid.error.js'
import {
  InboundPaymentEvent,
  InboundPaymentEventType,
} from '../application/ports/inbound-payment-event.type.js'
import { InvalidWebhookSignatureError } from '../application/errors/invalid-webhook-signature.error.js'

const STRIPE_API_VERSION = '2026-11-18.endive'

/**
 * The payment mode, 'payment' for a one time only payment, 'subscription' for a recurrent payment
 */
const PAYMENT_MODE = 'payment'
const CURRENCY = 'EUR'

/**
 * Payment methods whose payment is confirmed later, hours or days after the
 * customer finishes the checkout: bank debits, bank transfers
 * (customer_balance) and vouchers, as grouped in Stripe's payment methods
 * overview (https://docs.stripe.com/payments/payment-methods/overview). The
 * court is only held for minutes (EXPIRATION_TIME_IN_MINUTES in Reservation),
 * so they are excluded (see "Steps" in docs/reservation-flow.md). The rest are
 * managed in the Stripe Dashboard.
 */
const DELAYED_PAYMENT_METHOD_TYPES: Stripe.Checkout.SessionCreateParams.ExcludedPaymentMethodType[] =
  [
    'acss_debit',
    'au_becs_debit',
    'bacs_debit',
    'boleto',
    'customer_balance',
    'konbini',
    'multibanco',
    'nz_bank_account',
    'oxxo',
    'sepa_debit',
    'us_bank_account',
  ]

/**
 * The timeout to be applied to the checkout session. By Stripe definition the miminum value is 30, and one additional minute is added for covering slowness in the infrastructure
 */
const CHECKOUT_EXPIRATION_TIME = 31

/** Adapter that implements PaymentGateway with Stripe. */
@Injectable()
export class StripePaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(StripePaymentGateway.name)
  private readonly stripe: Stripe

  constructor(private readonly config: ConfigService) {
    const secretKey = this.config.getOrThrow<string>('STRIPE_SECRET_KEY')

    this.stripe = new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION })
  }

  async createPayment(
    params: CreatePaymentParams,
  ): Promise<PaymentCreationResponse> {
    const taxRateId = this.config.getOrThrow<string>('STRIPE_TAX_RATE_ID')
    const expiresAt = Temporal.Now.instant().add({
      minutes: CHECKOUT_EXPIRATION_TIME,
    }).epochMilliseconds

    const session = await this.stripe.checkout.sessions.create(
      {
        mode: PAYMENT_MODE,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: CURRENCY,
              unit_amount: params.amountInCents,
              product_data: { name: params.productName },
            },
            tax_rates: [taxRateId],
          },
        ],
        excluded_payment_method_types: DELAYED_PAYMENT_METHOD_TYPES,
        client_reference_id: params.reservationUuid,
        metadata: { bookingId: params.reservationUuid },
        expires_at: Math.floor(expiresAt / 1000),
        success_url: params.callbackUrl,
        // cancel_url: params.cancelUrl, TODO: To decide in the future if this should be implemented
      },
      { idempotencyKey: `checkout-${params.paymentUuid}` },
    )

    const url = session.url
    if (!url) {
      throw new Error('Checkout Url not available')
    }

    return {
      checkoutId: session.id,
      checkoutUrl: url,
    }
  }

  async expireCheckout(checkoutId: string): Promise<CheckoutExpirationResult> {
    try {
      await this.stripe.checkout.sessions.expire(checkoutId)
      return CheckoutExpirationResult.EXPIRATION_COMPLETED
    } catch (error) {
      // Stripe only expires an `open` session and does not document the error
      // code for the rest, so on a rejected request read the session's status.
      if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) {
        throw error // network, rate limit, auth: the next run retries
      }

      const session = await this.stripe.checkout.sessions.retrieve(checkoutId)

      switch (session.status) {
        case 'expired':
          return CheckoutExpirationResult.ALREADY_EXPIRED
        case 'complete':
          return CheckoutExpirationResult.ALREADY_PAID
        default:
          throw error // still `open` and Stripe refused anyway: unexpected
      }
    }
  }

  async createRefund(
    params: CreateRefundParams,
  ): Promise<RefundCreationResult> {
    const refund = await this.stripe.refunds.create(
      {
        payment_intent: params.gatewayPaymentId,
        reason: 'requested_by_customer',
        metadata: { bookingId: params.reservationUuid },
      },
      { idempotencyKey: `refund-${params.paymentUuid}` },
    )

    switch (refund.status) {
      case 'succeeded':
        return { refundId: refund.id, status: RefundCreationStatus.SUCCESS }
      case 'pending':
        return { refundId: refund.id, status: RefundCreationStatus.PENDING }
      default:
        // requires_action, failed, canceled or null: not expected on creation.
        throw new Error(
          `Unexpected refund status on creation: ${refund.status}`,
        )
    }
  }

  parseIncomingWebhookEvent(
    rawBody: Buffer,
    signature: string,
  ): InboundPaymentEvent {
    const webhookSecret = this.config.getOrThrow('STRIPE_WEBHOOK_SECRET')
    const paymentCompletedEventType = 'checkout.session.completed'
    const refundCreatedEventType = 'refund.created'
    const refundUpdatedEventType = 'refund.updated'
    const refundFailedEventType = 'refund.failed'

    let event: Stripe.Event
    try {
      // Verifies the HMAC over the raw bytes and that the timestamp is less than 5 minutes old (the default).
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      )
    } catch (error) {
      if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
        throw new InvalidWebhookSignatureError()
      }
      throw error
    }

    if (event.type === paymentCompletedEventType) {
      return this.parsePaymentCompletedEvent(event)
    }

    if (event.type === refundCreatedEventType) {
      return this.parseRefundCreatedEvent(event)
    }

    if (event.type === refundUpdatedEventType) {
      return this.parseRefundUpdatedEvent(event)
    }

    if (event.type === refundFailedEventType) {
      return this.parseRefundFailedEvent(event)
    }

    return { action: InboundPaymentEventType.IGNORE }
  }

  private parsePaymentCompletedEvent(
    event: Stripe.CheckoutSessionCompletedEvent,
  ): InboundPaymentEvent {
    const session = event.data.object

    if (session.payment_status !== 'paid') {
      return { action: InboundPaymentEventType.IGNORE } // asynchronous methods: a pending decision in reservation-flow.md
    }

    const bookingId = session.metadata?.bookingId
    const reservationUuid = this.toReservationUuid(bookingId)
    if (!reservationUuid) {
      this.logger.warn(
        'Checkout session without valid reservationUuid (bookingId)',
        {
          bookingId,
          eventId: event.id,
          sessionId: session.id,
        },
      )
      return { action: InboundPaymentEventType.IGNORE }
    }

    // An id in webhook events, which are never expanded; the SDK type also allows the object.
    const paymentIntent = session.payment_intent
    const gatewayPaymentId =
      typeof paymentIntent === 'string'
        ? paymentIntent
        : (paymentIntent?.id ?? null)

    return {
      action: InboundPaymentEventType.PAYMENT_COMPLETE,
      reservationUuid,
      gatewayPaymentId,
    }
  }

  private parseRefundCreatedEvent(
    event: Stripe.RefundCreatedEvent,
  ): InboundPaymentEvent {
    const refundId = event.data.object.id

    // The refund is matched by its payment, not by the bookingId in its
    // metadata, which refunds made in the Dashboard do not carry.
    const paymentIntent = event.data.object.payment_intent
    const gatewayPaymentId =
      typeof paymentIntent === 'string'
        ? paymentIntent
        : (paymentIntent?.id ?? null)

    if (!gatewayPaymentId) {
      this.logger.warn('Refund created without a payment intent', {
        eventId: event.id,
        refundId,
      })
      return { action: InboundPaymentEventType.IGNORE }
    }

    const status = this.toRefundCreationStatus(event.data.object.status)
    if (!status) {
      this.logger.warn('Refund created with a status we do not handle', {
        eventId: event.id,
        refundId,
        status: event.data.object.status,
      })
      return { action: InboundPaymentEventType.IGNORE }
    }

    return {
      action: InboundPaymentEventType.REFUND_CREATED,
      gatewayPaymentId,
      refundId,
      status,
    }
  }

  /**
   * Translates the status of a newly created refund in Stripe into the port's status. A new refund is `pending` or `succeeded`; any other status (`requires_action`, `canceled`) is not handled and gives null.
   * @param gatewayStatus the refund's status in Stripe.
   */
  private toRefundCreationStatus(
    gatewayStatus: string | null,
  ): RefundCreationStatus | null {
    switch (gatewayStatus) {
      case 'pending':
        return RefundCreationStatus.PENDING
      case 'succeeded':
        return RefundCreationStatus.SUCCESS
      default:
        return null
    }
  }

  /**
   * Parses a refund updated event received from Stripe. This situation will happen when the response from Stripe to the original creation request marks the refund as pending, once the refund is succesfully completed on Stripe side.
   */
  private parseRefundUpdatedEvent(
    event: Stripe.RefundUpdatedEvent,
  ): InboundPaymentEvent {
    const bookingId = event.data.object.metadata?.bookingId

    const paymentIntent = event.data.object.payment_intent
    const gatewayPaymentId =
      typeof paymentIntent === 'string'
        ? paymentIntent
        : (paymentIntent?.id ?? null)

    if (!gatewayPaymentId) {
      this.logger.warn(
        'Refund updated without valid gatewayPaymentId (paymentIntentId)',
        {
          bookingId,
          eventId: event.id,
          paymentIntent,
        },
      )
      return { action: InboundPaymentEventType.IGNORE }
    }

    return {
      action: InboundPaymentEventType.REFUND_SUCCEEDED,
      gatewayPaymentId,
    }
  }

  private parseRefundFailedEvent(
    event: Stripe.RefundFailedEvent,
  ): InboundPaymentEvent {
    const bookingId = event.data.object.metadata?.bookingId

    const paymentIntent = event.data.object.payment_intent
    const gatewayPaymentId =
      typeof paymentIntent === 'string'
        ? paymentIntent
        : (paymentIntent?.id ?? null)

    if (!gatewayPaymentId) {
      this.logger.warn(
        'Refund failed without valid gatewayPaymentId (paymentIntentId)',
        {
          bookingId,
          eventId: event.id,
          paymentIntent,
        },
      )

      return { action: InboundPaymentEventType.IGNORE }
    }

    return {
      action: InboundPaymentEventType.REFUND_FAILED,
      gatewayPaymentId,
    }
  }

  private toReservationUuid(
    bookingId: string | undefined,
  ): ReservationUuid | null {
    if (!bookingId) {
      return null
    }
    try {
      return parseUuid<ReservationUuid>(bookingId)
    } catch (error) {
      if (error instanceof InvalidUuidError) {
        return null
      }
      throw error
    }
  }
}
