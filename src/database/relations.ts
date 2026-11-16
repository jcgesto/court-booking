import { defineRelations } from 'drizzle-orm'
import * as schema from './schema.js'
import { reservationRelations } from '../reservations/infrastructure/reservations.relation.js'

export const relations = {
  ...defineRelations(schema),
  ...reservationRelations,
}
