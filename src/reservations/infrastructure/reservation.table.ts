import { timestamp, uuid } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { court } from './court.table.js'
import { ReservationStatus } from '../domain/shared/reservation-status.enum.js'
import { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'
import { CourtUuid } from '../domain/court/court-uuid.type.js'
import { customer } from './customer.table.js'
import { CustomerUuid } from '../domain/customer/customer-uuid.type.js'

export const statusEnum = reservationsSchema.enum('status', ReservationStatus)

export const reservation = reservationsSchema.table('reservation', {
  uuid: uuid('uuid').$type<ReservationUuid>().primaryKey(),

  startTime: timestamp('start_time', { withTimezone: true }).notNull(),
  endTime: timestamp('end_time', { withTimezone: true }).notNull(),
  status: statusEnum('status').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),

  courtUuid: uuid('court_uuid')
    .$type<CourtUuid>()
    .notNull()
    .references(() => court.uuid),
  customerUuid: uuid('customer_uuid')
    .$type<CustomerUuid>()
    .notNull()
    .references(() => customer.uuid),

  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})
