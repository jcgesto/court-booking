import { integer, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'
import { reservationsSchema } from './reservations.db-schema.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { reservation } from './reservation.table.js'
import { PaymentUuid } from '../../domain/payment/payment-uuid.type.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'

export const paymentStatusEnum = reservationsSchema.enum(
  'payment_status',
  PaymentStatus,
)

export const paymentChannelEnum = reservationsSchema.enum(
  'payment_channel',
  PaymentChannel,
)

export const payment = reservationsSchema.table('payment', {
  uuid: uuid('uuid').$type<PaymentUuid>().primaryKey(),

  amount: integer('amount').notNull(),
  channel: paymentChannelEnum('channel').notNull(),
  status: paymentStatusEnum('status').notNull(),
  checkoutId: varchar('checkout_id', { length: 255 }),
  gatewayPaymentId: varchar('gateway_payment_id', { length: 255 }).unique(),
  gatewayRefundId: varchar('gateway_refund_id', { length: 255 }),

  reservationUuid: uuid('reservation_uuid')
    .$type<ReservationUuid>()
    .notNull()
    .unique()
    .references(() => reservation.uuid, { onDelete: 'cascade' }),

  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})
