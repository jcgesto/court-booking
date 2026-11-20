// Drizzle schema: every table of the application is exported from here, so that
// drizzle-kit and the relations definition see the whole database.
// Tables are added as the domain modules are modelled.

export * from '../reservations/infrastructure/reservations.db-schema.js'
export * from '../reservations/infrastructure/court.table.js'
export * from '../reservations/infrastructure/reservation.table.js'
export * from '../reservations/infrastructure/customer.table.js'
export * from '../reservations/infrastructure/payment.table.js'
