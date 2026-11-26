import { InferSelectModel } from 'drizzle-orm'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { payment } from './payment.table.js'
import { Payment } from '../../domain/payment/payment.entity.js'

type PaymentRow = InferSelectModel<typeof payment>

export const paymentMapper = {
  toDomain(raw: PaymentRow): Payment {
    return Payment.restore(
      raw.uuid,
      raw.amount,
      raw.status,
      raw.checkoutId,
      raw.gatewayPaymentId,
      raw.gatewayRefundId,
    )
  },

  toPersistence(
    entity: Payment,
    reservationUuid: ReservationUuid,
  ): Omit<PaymentRow, 'createdAt' | 'updatedAt'> {
    return {
      uuid: entity.uuid,
      amount: entity.amount,
      status: entity.status,
      checkoutId: entity.checkoutId,
      gatewayPaymentId: entity.gatewayPaymentId,
      gatewayRefundId: entity.gatewayRefundId,
      reservationUuid,
    }
  },
}
