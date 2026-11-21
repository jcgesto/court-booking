import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { PaymentCreationResponse } from './payment-creation-response.js'

export interface CreatePaymentParams {
  amountInCents: number
  reservationUuid: ReservationUuid
  paymentUuid: PaymentUuid
  productName: string
  expiresAt: Date
  callbackUrl: string
}

export abstract class PaymentGatewayPort {
  abstract createPayment(
    params: CreatePaymentParams,
  ): Promise<PaymentCreationResponse>

  abstract completePayment(): boolean

  abstract createRefund(): boolean
}
