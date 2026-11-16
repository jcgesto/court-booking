import { InferInsertModel, InferSelectModel } from 'drizzle-orm'
import { Court } from '../domain/court/court.entity.js'
import { court } from './court.table.js'
import { ReservationStatus } from '../domain/shared/reservation-status.enum.js'
import { reservation } from './reservation.table.js'
import { reservationMapper } from './reservations.mapper.js'

type CourtRow = InferSelectModel<typeof court>
type ReservationRow = InferSelectModel<typeof reservation>

export const courtMapper = {
  toDomain(row: CourtRow & { reservations: ReservationRow[] }): Court {
    const activeAndPendingReservations = row.reservations.filter(
      (reservation) =>
        reservation.status === ReservationStatus.ACTIVE ||
        reservation.status === ReservationStatus.PENDING,
    )

    return Court.restore(
      row.uuid,
      row.name,
      row.sport,
      row.operatingIntervals,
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
      operatingIntervals: entity.operatingIntervals,
    }
  },
}
