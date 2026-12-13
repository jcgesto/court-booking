import {
  CreatePaymentParams,
  CreateRefundParams,
  GatewayRefund,
  PaymentGateway,
  RefundCreationResult,
  RefundCreationStatus,
} from '../application/ports/payment.gateway.js'
import { GatewayRefundStatus } from '../application/ports/gateway-refund-status.enum.js'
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
import { GetClubSettingsQuery } from '../application/ports/get-club-settings.query.js'

const STRIPE_API_VERSION = '2026-11-18.endive'

/**
 * The payment mode, 'payment' for a one time only payment, 'subscription' for a recurrent payment
 */
const PAYMENT_MODE = 'payment'

/**
 * Payment methods whose payment is confirmed later, hours or days after the
 * customer finishes the checkout: bank debits, bank transfers
 * (customer_balance) and vouchers, as grouped in Stripe's payment methods
 * overview (https://docs.stripe.com/payments/payment-methods/overview). The
 * court is only held for minutes (EXPIRATION_TIME_IN_MINUTES in Reservation),
 * so they are excluded (see "Steps" in docs/reservation-flow.md). The rest are
 * managed in the Stripe Dashboard.
 */
const DELAYED_PAYMENT_METHOD_TYPES: Stripe.Checkout.SessionCreateParams.ExcludedPaymentMethodType[] = [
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

  constructor(
    private readonly configService: ConfigService,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {
    const secretKey = this.configService.getOrThrow<string>('STRIPE_SECRET_KEY')

    this.stripe = new Stripe(secretKey, { apiVersion: STRIPE_API_VERSION })
  }

  async createPayment(
    params: CreatePaymentParams,
  ): Promise<PaymentCreationResponse> {
    const {
      currency,
      payments,
    } = await this.getClubSettingsQuery.execute()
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
              currency,
              unit_amount: params.amountInCents,
              product_data: { name: params.productName },
            },
            tax_rates: [payments.taxRateId],
          },
        ],
        excluded_payment_method_types: DELAYED_PAYMENT_METHOD_TYPES,
        client_reference_id: params.reservationUuid,
        metadata: { bookingId: params.reservationUuid },
        expires_at: Math.floor(expiresAt / 1000),
        success_url: params.callbackUrl,
        // cancel_url: params.cancelUrl, TODO: To decide in the future if this should be implemented
      },
      {
        idempotencyKey: `checkout-${params.paymentUuid}`,
        stripeAccount: payments.accountId,
      },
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
    const requestOptions = await this.getClubRequestOptions()

    try {
      await this.stripe.checkout.sessions.expire(
        checkoutId,
        {},
        requestOptions,
      )
      return CheckoutExpirationResult.EXPIRATION_COMPLETED
    } catch (error) {
      // Stripe only expires an `open` session and does not document the error
      // code for the rest, so on a rejected request read the session's status.
      if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) {
        throw error // network, rate limit, auth: the next run retries
      }

      const session = await this.stripe.checkout.sessions.retrieve(
        checkoutId,
        {},
        requestOptions,
      )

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
    const requestOptions = await this.getClubRequestOptions()
    const refund = await this.stripe.refunds.create(
      {
        payment_intent: params.gatewayPaymentId,
        reason: 'requested_by_customer',
        metadata: { bookingId: params.reservationUuid },
      },
      {
        ...requestOptions,
        idempotencyKey: `refund-${params.paymentUuid}`,
      },
    )

    switch (refund.status) {
      case 'succeeded':
        return {
          refundId: refund.id,
          status: RefundCreationStatus.SUCCESS,
        }
      case 'pending':
        return {
          refundId: refund.id,
          status: RefundCreationStatus.PENDING,
        }
      default:
        // requires_action, failed, canceled or null: not expected on creation.
        throw new Error(
          `Unexpected refund status on creation: ${refund.status}`,
        )
    }
  }

  async getRefund(refundId: string): Promise<GatewayRefund> {
    const requestOptions = await this.getClubRequestOptions()
    const refund = await this.stripe.refunds.retrieve(
      refundId,
      {},
      requestOptions,
    )

    return {
      refundId: refund.id,
      status: this.toGatewayRefundStatus(refund.status),
    }
  }

  /**
   * Reads the club's connected account and returns the request options that make a call act on it, as
   * every payment and refund of the club lives in its account, not in the platform's.
   */
  private async getClubRequestOptions(): Promise<Stripe.RequestOptions> {
    const { payments } = await this.getClubSettingsQuery.execute()

    return { stripeAccount: payments.accountId }
  }

  /**
   * Translates the status of a refund in Stripe into the port's status. `requires_action` and `canceled` are not handled and give null.
   * @param status the refund's status in Stripe.
   */
  private toGatewayRefundStatus(
    status: string | null,
  ): GatewayRefundStatus | null {
    switch (status) {
      case 'pending':
        return GatewayRefundStatus.PENDING
      case 'succeeded':
        return GatewayRefundStatus.SUCCEEDED
      case 'failed':
        return GatewayRefundStatus.FAILED
      default:
        return null
    }
  }

  async parseIncomingWebhookEvent(
    rawBody: Buffer,
    signature: string,
  ): Promise<InboundPaymentEvent> {
    const webhookSecret = this.configService.getOrThrow('STRIPE_WEBHOOK_SECRET')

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

    const { payments } = await this.getClubSettingsQuery.execute()
    const isClubEvent = event.account === payments.accountId

    if (!isClubEvent) {
      this.logger.warn('Stripe event from an account other than the club\'s', {
        eventId: event.id,
        eventType: event.type,
        account: event.account,
      })
      return { action: InboundPaymentEventType.IGNORE }
    }

    switch (event.type) {
      case 'checkout.session.completed':
        return this.parsePaymentCompletedEvent(event)
      case 'refund.created':
      case 'refund.updated':
      case 'refund.failed':
        return this.parseRefundUpdatedEvent(event)
      default:
        return { action: InboundPaymentEventType.IGNORE }
    }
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
    const gatewayPaymentId = typeof paymentIntent === 'string'
      ? paymentIntent
      : (paymentIntent?.id ?? null)

    return {
      action: InboundPaymentEventType.PAYMENT_COMPLETE,
      reservationUuid,
      gatewayPaymentId,
    }
  }

  private parseRefundUpdatedEvent(
    event:
      | Stripe.RefundUpdatedEvent
      | Stripe.RefundCreatedEvent
      | Stripe.RefundFailedEvent,
  ): InboundPaymentEvent {
    const refundId = event.data.object.id

    const paymentIntent = event.data.object.payment_intent
    const gatewayPaymentId = typeof paymentIntent === 'string'
      ? paymentIntent
      : (paymentIntent?.id ?? null)

    if (!gatewayPaymentId) {
      this.logger.warn(
        'Refund updated without valid gatewayPaymentId (paymentIntentId)',
        {
          bookingId: event.data.object.metadata?.bookingId,
          eventId: event.id,
          paymentIntent,
        },
      )
      return { action: InboundPaymentEventType.IGNORE }
    }

    return {
      action: InboundPaymentEventType.REFUND_UPDATED,
      gatewayPaymentId,
      refundId,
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
