import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../domain/court/court.repository.js'
import { Court } from '../domain/court/court.entity.js'
import { CourtUuid } from '../domain/court/court-uuid.type.js'
import { InjectDrizzle } from '@nestjs/drizzle'
import type { Database } from '../../database/database.js'
import { courtMapper } from './court.mapper.js'
import { court } from '../infrastructure/court.table.js'
import { customerMapper } from './customer.mapper.js'
import { reservationMapper } from './reservations.mapper.js'
import { customer } from './customer.table.js'
import { reservation } from './reservation.table.js'
import { sql } from 'drizzle-orm'

@Injectable()
export class DrizzleCourtRepository implements CourtRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findByUuid(uuid: CourtUuid): Promise<Court | null> {
    const row = await this.db.query.court.findFirst({
      where: { uuid },
      with: {
        reservations: { with: { customer: true } },
      },
    })

    return row ? courtMapper.toDomain(row) : null
  }

  async existsByName(name: string): Promise<boolean> {
    const court = await this.db.query.court.findFirst({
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

    await this.db.transaction(async (tx) => {
      await tx
        .insert(court)
        .values(courtRow)
        .onConflictDoUpdate({
          target: court.uuid,
          set: {
            name: courtRow.name,
            sport: courtRow.sport,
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
    })
  }

  delete(_entity: Court): Promise<void> {
    throw new Error('Method not implemented.')
  }
}
