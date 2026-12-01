import { char, timestamp, uuid } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { reservation } from './reservation.table.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export const reservationAccessToken = reservationsSchema.table(
  'reservation_access_token',
  {
    reservationUuid: uuid('reservation_uuid')
      .$type<ReservationUuid>()
      .primaryKey()
      .references(() => reservation.uuid, { onDelete: 'cascade' }),

    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
)
