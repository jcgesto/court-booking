import { index, timestamp, uuid } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { court } from './court.table.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'

export const reservationStatusEnum = reservationsSchema.enum(
  'reservation_status',
  ReservationStatus,
)

export const reservation = reservationsSchema.table(
  'reservation',
  {
    uuid: uuid('uuid').$type<ReservationUuid>().primaryKey(),

    startTime: timestamp('start_time', {
      withTimezone: false,
      mode: 'string',
    }).notNull(),
    endTime: timestamp('end_time', {
      withTimezone: false,
      mode: 'string',
    }).notNull(),
    status: reservationStatusEnum('status').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),

    courtUuid: uuid('court_uuid')
      .$type<CourtUuid>()
      .notNull()
      .references(() => court.uuid),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  // PostgreSQL does not index foreign keys; loading a court's reservations filters by it.
  (table) => [index('reservation_court_uuid_idx').on(table.courtUuid)],
)
