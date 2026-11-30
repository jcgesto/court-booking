import type { ReservationUuid } from '../reservation/reservation-uuid.type.js'
import { PaymentUuid } from './payment-uuid.type.js'
import type { Payment } from './payment.entity.js'

/** Port that defines the persistence operations of the Payment aggregate. */
export abstract class PaymentRepository {
  abstract findByUuid(uuid: PaymentUuid): Promise<Payment | null>
  abstract findByReservationUuid(uuid: ReservationUuid): Promise<Payment | null>
  abstract findByGatewayPaymentId(
    gatewayPaymentId: string,
  ): Promise<Payment | null>
  abstract save(payment: Payment): Promise<void>
}
