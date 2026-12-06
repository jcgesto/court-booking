import { integer, jsonb, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { Sport } from '../../domain/court/sport.enum.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Weekday } from '../../domain/court/week-day.enum.js'

export const sportEnum = reservationsSchema.enum('sport', Sport)

export const court = reservationsSchema.table('court', {
  uuid: uuid('uuid').$type<CourtUuid>().primaryKey(),

  name: varchar('name', { length: 255 }).notNull().unique(),
  sport: sportEnum('sport').notNull(),
  costPerSlot: integer('cost_per_slot').notNull(),
  driftProbe: varchar('drift_probe', { length: 255 }),
  operatingIntervals: jsonb('operating_intervals')
    .$type<{ weekDay: Weekday; start: string; end: string }[]>()
    .notNull(),

  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),

  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})
