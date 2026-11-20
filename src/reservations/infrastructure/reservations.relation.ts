import { defineRelationsPart } from 'drizzle-orm'
import { court } from './court.table.js'
import { reservation } from './reservation.table.js'
import { customer } from './customer.table.js'
import { payment } from './payment.table.js'

export const reservationRelations = defineRelationsPart(
  { court, reservation, customer, payment },
  (r) => ({
    court: {
      reservations: r.many.reservation(),
    },
    reservation: {
      court: r.one.court({
        from: r.reservation.courtUuid,
        to: r.court.uuid,
        optional: false,
      }),
      customer: r.one.customer({ optional: false }),
      payment: r.one.payment({ optional: false }),
    },
    customer: {
      reservation: r.one.reservation({
        from: r.customer.reservationUuid,
        to: r.reservation.uuid,
        optional: false,
      }),
    },
    payment: {
      reservation: r.one.reservation({
        from: r.payment.reservationUuid,
        to: r.reservation.uuid,
        optional: false,
      }),
    },
  }),
)
