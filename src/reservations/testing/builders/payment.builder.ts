import { faker } from '@faker-js/faker'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'

export type PaymentBuilderOptions = Partial<{
  uuid: PaymentUuid
  reservationUuid: ReservationUuid
  amount: number
  channel: PaymentChannel
  status: PaymentStatus
  checkoutId: string | null
  gatewayPaymentId: string | null
  gatewayRefundId: string | null
}>

/**
 * Builds a stored payment, `REGISTERED` and `ONLINE`, with a random amount and without a checkout id, gateway payment id or gateway refund id if not given.
 * The amount is not derived from the reservation: a stored payment keeps what was charged.
 */
export class PaymentBuilder {
  constructor(private readonly options: PaymentBuilderOptions = {}) {}

  build(): Payment {
    const {
      uuid = newUuid<PaymentUuid>(),
      reservationUuid = newUuid<ReservationUuid>(),
      amount = faker.number.int({
        min: 1,
        max: 50000,
      }),
      channel = PaymentChannel.ONLINE,
      status = PaymentStatus.REGISTERED,
      checkoutId = null,
      gatewayPaymentId = null,
      gatewayRefundId = null,
    } = this.options

    return Payment.restore(
      uuid,
      reservationUuid,
      amount,
      channel,
      status,
      checkoutId,
      gatewayPaymentId,
      gatewayRefundId,
    )
  }
}

export const buildPayment = (options?: PaymentBuilderOptions): PaymentBuilder =>
  new PaymentBuilder(options)
