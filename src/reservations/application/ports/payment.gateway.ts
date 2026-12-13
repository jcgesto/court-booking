import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { PaymentCreationResponse } from './payment-creation-response.type.js'
import { CheckoutExpirationResult } from './checkout-expiration-result.enum.js'
import { InboundPaymentEvent } from './inbound-payment-event.type.js'
import { GatewayRefundStatus } from './gateway-refund-status.enum.js'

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

/** A refund as the payment gateway has it now. */
export interface GatewayRefund {
  refundId: string
  /** Null for a status the platform does not handle. */
  status: GatewayRefundStatus | null
}

/** Port that defines the operations of the payment gateway: charging and refunding reservations. */
export abstract class PaymentGateway {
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

  /**
   * Retrieves a refund from the payment gateway with its current status.
   * @param refundId the payment gateway's id of the refund.
   */
  abstract getRefund(refundId: string): Promise<GatewayRefund>

  abstract parseIncomingWebhookEvent(
    rawBody: Buffer,
    signature: string,
  ): Promise<InboundPaymentEvent>
}
