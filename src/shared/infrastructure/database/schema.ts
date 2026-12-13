// Drizzle schema: every table of the application is exported from here, so that
// drizzle-kit and the relations definition see the whole database.

export * from '../../../reservations/infrastructure/persistence/reservations.db-schema.js'
export * from '../../../reservations/infrastructure/persistence/court.table.js'
export * from '../../../reservations/infrastructure/persistence/reservation.table.js'
export * from '../../../reservations/infrastructure/persistence/customer.table.js'
export * from '../../../reservations/infrastructure/persistence/payment.table.js'
export * from '../../../reservations/infrastructure/persistence/reservation-access-token.table.js'
