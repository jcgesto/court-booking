import { newUuid } from '../../shared/domain/uuid.type.js'
import { CourtUuid } from '../domain/court/court-uuid.type.js'
import { Customer } from '../domain/customer/customer.entity.js'
import { Reservation } from '../domain/reservation/reservation.entity.js'
import { PaymentChannel } from '../domain/shared/payment-channel.enum.js'
import { getCustomer } from './customer.fixtures.js'
import { getRandomDay } from './reservation-date.fixtures.js'
import { getReservationRange } from './reservation-range.fixtures.js'

type ReservationOptions = {
  /** HH:mm */
  start: string
  /** HH:mm */
  end: string
} & Partial<{
  courtUuid: CourtUuid
  customer: Customer
  /** YYYY-MM-DD */
  day: string
  channel: PaymentChannel
}>

export const getReservation = ({
  start,
  end,
  courtUuid = newUuid<CourtUuid>(),
  customer = getCustomer(),
  day = getRandomDay(),
  channel = PaymentChannel.ONLINE,
}: ReservationOptions): Reservation =>
  Reservation.create(
    courtUuid,
    customer,
    getReservationRange({
      day,
      start,
      end,
    }),
    channel,
  )
