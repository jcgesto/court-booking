import { PaymentUuid } from '../payment/payment-uuid.type.js'

export interface RefundablePayment {
  readonly paymentUuid: PaymentUuid
  readonly gatewayPaymentId: string
}
