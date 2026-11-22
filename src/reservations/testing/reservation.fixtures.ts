import { faker } from '@faker-js/faker'
import { newUuid } from '../../shared/domain/uuid.type.js'
import { CourtUuid } from '../domain/court/court-uuid.type.js'
import { Customer } from '../domain/customer/customer.entity.js'
import { Reservation } from '../domain/reservation/reservation.entity.js'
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
  costPerSlot: number
}>

export const getReservation = ({
  start,
  end,
  courtUuid = newUuid<CourtUuid>(),
  customer = getCustomer(),
  day = getRandomDay(),
  costPerSlot = faker.number.int({ min: 1, max: 5000 }),
}: ReservationOptions): Reservation =>
  Reservation.create(
    courtUuid,
    customer,
    getReservationRange({ day, start, end }),
    costPerSlot,
  )
