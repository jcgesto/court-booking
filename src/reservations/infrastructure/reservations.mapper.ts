import { InferSelectModel } from 'drizzle-orm'
import { reservation } from './reservation.table.js'
import { Reservation } from '../domain/reservation/reservation.entity.js'
import { ReservationDate } from '../domain/shared/reservation-date.value-object.js'

type ReservationRow = InferSelectModel<typeof reservation>

export const reservationMapper = {
  toDomain(raw: ReservationRow): Reservation {
    return Reservation.restore(
      raw.uuid,
      raw.courtUuid,
      raw.customerUuid,
      ReservationDate.create(raw.startTime),
      ReservationDate.create(raw.endTime),
      raw.expiresAt,
      raw.status,
    )
  },

  toPersistence(
    entity: Reservation,
  ): Omit<ReservationRow, 'createdAt' | 'updatedAt'> {
    return {
      uuid: entity.uuid,
      courtUuid: entity.courtUuid,
      customerUuid: entity.customerUuid,
      startTime: entity.startTime.value,
      endTime: entity.endTime.value,
      expiresAt: entity.expiresAt,
      status: entity.status,
    }
  },
}
