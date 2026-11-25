import { faker } from '@faker-js/faker'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'

export type PaymentBuilderOptions = Partial<{
  uuid: PaymentUuid
  amount: number
  status: PaymentStatus
  checkoutId: string | null
  gatewayPaymentId: string | null
}>

/**
 * Builds a stored payment, `REGISTERED`, with a random amount and without a checkout id or gateway payment id if not given.
 * The amount is not derived from the reservation: a stored payment keeps what was charged.
 */
export class PaymentBuilder {
  constructor(private readonly options: PaymentBuilderOptions = {}) {}

  build(): Payment {
    const {
      uuid = newUuid<PaymentUuid>(),
      amount = faker.number.int({ min: 1, max: 50000 }),
      status = PaymentStatus.REGISTERED,
      checkoutId = null,
      gatewayPaymentId = null,
    } = this.options

    return Payment.restore(uuid, amount, status, checkoutId, gatewayPaymentId)
  }
}

export const buildPayment = (options?: PaymentBuilderOptions): PaymentBuilder =>
  new PaymentBuilder(options)
