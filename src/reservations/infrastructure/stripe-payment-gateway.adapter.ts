import {
  CreatePaymentParams,
  PaymentGatewayPort,
} from '../application/ports/payment-gateway.port.js'
import { ConfigService } from '@nestjs/config'
import Stripe from 'stripe'
import { PaymentCreationResponse } from '../application/ports/payment-creation-response.js'
import { Injectable } from '@nestjs/common'
import { CheckoutExpirationResult } from '../application/ports/checkout-expiration-result.enum.js'

const STRIPE_API_VERSION = '2026-11-18.endive'

/**
 * The payment mode, 'payment' for a one time only payment, 'subscription' for a recurrent payment
 */
const PAYMENT_MODE = 'payment'
const CURRENCY = 'EUR'

/**
 * The timeout to be applied to the checkout session. By Stripe definition the miminum value is 30, and one additional minute is added for covering slowness in the infrastructure
 */
const CHECKOUT_EXPIRATION_TIME = 31

@Injectable()
export class StripePaymentGatewayAdapter implements PaymentGatewayPort {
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
          return CheckoutExpirationResult.ALREADY_EXPIRED // already expired: by an earlier run, or by `expires_at`
        case 'complete':
          return CheckoutExpirationResult.ALREADY_PAID // the customer paid in time: leave it to the webhook
        default:
          throw error // still `open` and Stripe refused anyway: unexpected
      }
    }
  }

  completePayment(): boolean {
    throw new Error('Method not implemented.')
  }

  createRefund(): boolean {
    throw new Error('Method not implemented.')
  }
}
