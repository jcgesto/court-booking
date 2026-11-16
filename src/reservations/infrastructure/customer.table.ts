import { timestamp, uuid, varchar } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { CustomerUuid } from '../domain/customer/customer-uuid.type.js'

export const customer = reservationsSchema.table('customer', {
  uuid: uuid('uuid').$type<CustomerUuid>().primaryKey(),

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
