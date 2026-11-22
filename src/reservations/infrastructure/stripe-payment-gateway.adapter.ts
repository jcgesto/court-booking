import {
  CreatePaymentParams,
  PaymentGatewayPort,
} from '../application/ports/payment-gateway.port.js'
import { ConfigService } from '@nestjs/config'
import Stripe from 'stripe'
import { PaymentCreationResponse } from '../application/ports/payment-creation-response.js'
import { Injectable } from '@nestjs/common'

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

  completePayment(): boolean {
    throw new Error('Method not implemented.')
  }

  createRefund(): boolean {
    throw new Error('Method not implemented.')
  }
}
