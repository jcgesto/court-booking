import { Injectable } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { paymentMapper } from './payment.mapper.js'
import { payment } from './payment.table.js'
import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'

/** Adapter that implements PaymentRepository with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzlePaymentRepository implements PaymentRepository {
  constructor(
    private readonly drizzleTransactionManager: DrizzleTransactionManager,
  ) {}

  async findByUuid(uuid: PaymentUuid): Promise<Payment | null> {
    const row = await this.drizzleTransactionManager.executor.query.payment.findFirst({
      where: { uuid },
    })

    return row
      ? paymentMapper.toDomain(row)
      : null
  }

  async findByReservationUuid(uuid: ReservationUuid): Promise<Payment | null> {
    const row = await this.drizzleTransactionManager.executor.query.payment.findFirst({
      where: { reservationUuid: uuid },
    })

    return row
      ? paymentMapper.toDomain(row)
      : null
  }

  async findByGatewayPaymentId(
    gatewayPaymentId: string,
  ): Promise<Payment | null> {
    const row = await this.drizzleTransactionManager.executor.query.payment.findFirst({
      where: { gatewayPaymentId },
    })

    return row
      ? paymentMapper.toDomain(row)
      : null
  }

  async save(entity: Payment): Promise<void> {
    await this.drizzleTransactionManager.executor
      .insert(payment)
      .values(paymentMapper.toPersistence(entity))
      .onConflictDoUpdate({
        target: payment.uuid,
        set: {
          status: sql.raw('excluded."status"'),
          checkoutId: sql.raw('excluded."checkout_id"'),
          gatewayPaymentId: sql.raw('excluded."gateway_payment_id"'),
          gatewayRefundId: sql.raw('excluded."gateway_refund_id"'),
        },
      })
  }
}
