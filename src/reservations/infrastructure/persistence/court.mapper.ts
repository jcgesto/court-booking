import { InferInsertModel, InferSelectModel } from 'drizzle-orm'
import { Court } from '../../domain/court/court.entity.js'
import { court } from './court.table.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { reservation } from './reservation.table.js'
import { customer } from './customer.table.js'
import { reservationMapper } from './reservations.mapper.js'
import { CourtOperatingInterval } from '../../domain/court/court-operating-interval.value-object.js'
import { payment } from './payment.table.js'

type CourtRow = InferSelectModel<typeof court>
type ReservationRow = InferSelectModel<typeof reservation>
type CustomerRow = InferSelectModel<typeof customer>
type PaymentRow = InferSelectModel<typeof payment>

export const courtMapper = {
  toDomain(
    row: CourtRow & {
      reservations: (ReservationRow & {
        customer: CustomerRow
        payment: PaymentRow
      })[]
    },
  ): Court {
    const activeAndPendingReservations = row.reservations.filter(
      (reservation) =>
        reservation.status === ReservationStatus.ACTIVE ||
        reservation.status === ReservationStatus.PENDING,
    )

    const operatingIntervals = row.operatingIntervals.map((interval) =>
      CourtOperatingInterval.create(
        interval.weekDay,
        interval.start,
        interval.end,
      ),
    )

    return Court.restore(
      row.uuid,
      row.name,
      row.sport,
      row.costPerSlot,
      operatingIntervals,
      activeAndPendingReservations.map((reservation) =>
        reservationMapper.toDomain(reservation),
      ),
    )
  },

  toPersistence(
    entity: Court,
  ): Omit<InferInsertModel<typeof court>, 'createdAt' | 'updatedAt'> {
    return {
      uuid: entity.uuid,
      name: entity.name,
      sport: entity.sport,
      costPerSlot: entity.costPerSlot,
      operatingIntervals: entity.operatingIntervals,
    }
  },
}
