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
        payment_intent_data: {
          capture_method: 'manual',
          metadata: { bookingId: params.reservationUuid },
        },
        expires_at: Math.floor(params.expiresAt.getTime() / 1000),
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
      sessionId: session.id,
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
