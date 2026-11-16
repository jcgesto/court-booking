import { defineRelations } from 'drizzle-orm'
import { court } from './court.table.js'
import { reservation } from './reservation.table.js'
import { customer } from './customer.table.js'

export const reservationRelations = defineRelations(
  { court, reservation, customer },
  (r) => ({
    court: {
      reservations: r.many.reservation(),
    },
    reservation: {
      court: r.one.court({
        from: r.reservation.courtUuid,
        to: r.court.uuid,
      }),
      customer: r.one.customer({
        from: r.reservation.customerUuid,
        to: r.customer.uuid,
      }),
    },
  }),
)
