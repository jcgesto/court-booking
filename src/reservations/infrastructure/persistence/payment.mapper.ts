import { InferSelectModel } from 'drizzle-orm'
import { payment } from './payment.table.js'
import { Payment } from '../../domain/payment/payment.entity.js'

type PaymentRow = InferSelectModel<typeof payment>

export const paymentMapper = {
  toDomain(raw: PaymentRow): Payment {
    return Payment.restore(
      raw.uuid,
      raw.reservationUuid,
      raw.amount,
      raw.channel,
      raw.status,
      raw.checkoutId,
      raw.gatewayPaymentId,
      raw.gatewayRefundId,
    )
  },

  toPersistence(entity: Payment): Omit<PaymentRow, 'createdAt' | 'updatedAt'> {
    return {
      uuid: entity.uuid,
      amount: entity.amount,
      channel: entity.channel,
      status: entity.status,
      checkoutId: entity.checkoutId,
      gatewayPaymentId: entity.gatewayPaymentId,
      gatewayRefundId: entity.gatewayRefundId,
      reservationUuid: entity.reservationUuid,
    }
  },
}
