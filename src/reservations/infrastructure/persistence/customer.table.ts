import { timestamp, uuid, varchar } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { CustomerUuid } from '../../domain/customer/customer-uuid.type.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { reservation } from './reservation.table.js'

export const customer = reservationsSchema.table('customer', {
  uuid: uuid('uuid').$type<CustomerUuid>().primaryKey(),

  // Each reservation has its own customer snapshot: UNIQUE keeps it 1:1 and
  // deleting the reservation deletes its customer.
  reservationUuid: uuid('reservation_uuid')
    .$type<ReservationUuid>()
    .notNull()
    .unique()
    .references(() => reservation.uuid, { onDelete: 'cascade' }),

  fullName: varchar('full_name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  phoneNumber: varchar('phone_number', { length: 20 }).notNull(),

  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})
