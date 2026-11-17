import { InferSelectModel } from 'drizzle-orm'
import { reservation } from './reservation.table.js'
import { Reservation } from '../domain/reservation/reservation.entity.js'
import { ReservationDate } from '../domain/shared/reservation-date.value-object.js'
import { customer } from './customer.table.js'
import { customerMapper } from './customer.mapper.js'

type ReservationRow = InferSelectModel<typeof reservation>
type CustomerRow = InferSelectModel<typeof customer>

export const reservationMapper = {
  toDomain(raw: ReservationRow & { customer: CustomerRow }): Reservation {
    const customer = customerMapper.toDomain(raw.customer)

    return Reservation.restore(
      raw.uuid,
      raw.courtUuid,
      customer,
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
      startTime: entity.startTime.value,
      endTime: entity.endTime.value,
      expiresAt: entity.expiresAt,
      status: entity.status,
    }
  },
}
