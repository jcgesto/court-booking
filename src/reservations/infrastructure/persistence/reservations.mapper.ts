import { InferSelectModel } from 'drizzle-orm'
import { reservation } from './reservation.table.js'
import { Reservation } from '../../domain/reservation/reservation.entity.js'
import { ReservationDate } from '../../domain/shared/reservation-date.value-object.js'
import { customer } from './customer.table.js'
import { customerMapper } from './customer.mapper.js'
import { payment } from './payment.table.js'
import { paymentMapper } from './payment.mapper.js'

type ReservationRow = InferSelectModel<typeof reservation>
type CustomerRow = InferSelectModel<typeof customer>
type PaymentRow = InferSelectModel<typeof payment>

/**
 * Formats a PostgreSql date string to the input format expected by the ReservationDate value object 'YYYY-MM-DDTHH:SS'
 * @param value
 * @returns
 */
const toLocalDateTime = (value: string): string =>
  value.slice(0, 16).replace(' ', 'T')

export const reservationMapper = {
  toDomain(
    raw: ReservationRow & { customer: CustomerRow; payment: PaymentRow },
  ): Reservation {
    const customer = customerMapper.toDomain(raw.customer)
    const payment = paymentMapper.toDomain(raw.payment)

    return Reservation.restore(
      raw.uuid,
      raw.courtUuid,
      customer,
      payment,
      ReservationDate.create(toLocalDateTime(raw.startTime)),
      ReservationDate.create(toLocalDateTime(raw.endTime)),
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
      startTime: entity.startTime.value.toString(),
      endTime: entity.endTime.value.toString(),
      expiresAt: entity.expiresAt,
      status: entity.status,
    }
  },
}
