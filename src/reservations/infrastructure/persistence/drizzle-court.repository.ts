import { Injectable } from '@nestjs/common'
import { customerMapper } from './customer.mapper.js'
import { reservation } from './reservation.table.js'
import { sql } from 'drizzle-orm'
import { paymentMapper } from './payment.mapper.js'
import { reservationMapper } from './reservations.mapper.js'
import { courtMapper } from './court.mapper.js'
import { court } from './court.table.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { DrizzleTransactionManager } from '../../../database/drizzle-transaction.manager.js'
import { Court } from '../../domain/court/court.entity.js'
import { customer } from './customer.table.js'
import { payment } from './payment.table.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

/** Adapter that implements CourtRepository with Drizzle and PostgreSQL. */
@Injectable()
export class DrizzleCourtRepository implements CourtRepository {
  constructor(private readonly transactions: DrizzleTransactionManager) {}

  async findByUuid(uuid: CourtUuid): Promise<Court | null> {
    const row = await this.transactions.executor.query.court.findFirst({
      where: { uuid },
      with: {
        reservations: {
          with: {
            customer: true,
            payment: true,
          },
        },
      },
    })

    return row ? courtMapper.toDomain(row) : null
  }

  async findByReservationUuid(uuid: ReservationUuid): Promise<Court | null> {
    const row = await this.transactions.executor.query.court.findFirst({
      where: {
        reservations: {
          uuid,
        },
      },
      with: {
        reservations: {
          with: {
            customer: true,
            payment: true,
          },
        },
      },
    })

    return row ? courtMapper.toDomain(row) : null
  }

  async existsByName(name: string): Promise<boolean> {
    const court = await this.transactions.executor.query.court.findFirst({
      where: { name },
    })

    return !!court
  }

  async save(entity: Court): Promise<void> {
    const courtRow = courtMapper.toPersistence(entity)
    const reservationRows = entity.activeAndPendingReservations.map((r) =>
      reservationMapper.toPersistence(r),
    )
    const customerRows = entity.activeAndPendingReservations.map((r) =>
      customerMapper.toPersistence(r.customer, r.uuid),
    )
    const paymentRows = entity.activeAndPendingReservations.map((r) =>
      paymentMapper.toPersistence(r.payment),
    )

    // Joins the use case's transaction, or opens its own outside one.
    await this.transactions.run(async () => {
      const tx = this.transactions.executor

      await tx
        .insert(court)
        .values(courtRow)
        .onConflictDoUpdate({
          target: court.uuid,
          set: {
            name: courtRow.name,
            sport: courtRow.sport,
            costPerSlot: courtRow.costPerSlot,
            operatingIntervals: courtRow.operatingIntervals,
          },
        })

      if (reservationRows.length > 0) {
        await tx
          .insert(reservation)
          .values(reservationRows)
          .onConflictDoUpdate({
            target: reservation.uuid,
            set: { status: sql.raw('excluded."status"') },
          })
      }

      // After reservations: customer.reservation_uuid references reservation.
      if (customerRows.length > 0) {
        await tx.insert(customer).values(customerRows).onConflictDoNothing()
      }

      // After reservations: payment.reservation_uuid references reservation.
      if (paymentRows.length > 0) {
        await tx
          .insert(payment)
          .values(paymentRows)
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
    })
  }

  delete(_entity: Court): Promise<void> {
    throw new Error('Method not implemented.')
  }
}
