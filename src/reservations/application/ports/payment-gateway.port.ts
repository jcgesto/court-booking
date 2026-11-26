import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { PaymentCreationResponse } from './payment-creation-response.js'
import { CheckoutExpirationResult } from './checkout-expiration-result.enum.js'
import { InboundPaymentEvent } from './inbound-payment-event.js'

export interface CreatePaymentParams {
  amountInCents: number
  reservationUuid: ReservationUuid
  paymentUuid: PaymentUuid
  productName: string
  callbackUrl: string
}

export interface CreateRefundParams {
  reservationUuid: ReservationUuid
  paymentUuid: PaymentUuid
  gatewayPaymentId: string
}

export enum RefundCreationStatus {
  SUCCESS = 'SUCCESS',
  PENDING = 'PENDING',
}

export interface RefundCreationResult {
  refundId: string
  status: RefundCreationStatus
}

export abstract class PaymentGatewayPort {
  abstract createPayment(
    params: CreatePaymentParams,
  ): Promise<PaymentCreationResponse>

  abstract expireCheckout(checkoutId: string): Promise<CheckoutExpirationResult>

  /**
   * Requests a full refund of a payment from the payment gateway.
   */
  abstract createRefund(
    params: CreateRefundParams,
  ): Promise<RefundCreationResult>

  abstract parseIncomingWebhookEvent(
    rawBody: Buffer,
    signature: string,
  ): InboundPaymentEvent
}
