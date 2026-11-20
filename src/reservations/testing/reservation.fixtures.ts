import { faker } from '@faker-js/faker'
import { newUuid } from '../../shared/domain/uuid.type.js'
import { CourtUuid } from '../domain/court/court-uuid.type.js'
import { Customer } from '../domain/customer/customer.entity.js'
import { Payment } from '../domain/payment/payment.entity.js'
import { Reservation } from '../domain/reservation/reservation.entity.js'
import { ReservationUuid } from '../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../domain/shared/reservation-status.enum.js'
import { getCustomer } from './customer.fixtures.js'
import { getPayment } from './payment.fixtures.js'
import {
  getReservationDate,
  getRandomDay,
} from './reservation-date.fixtures.js'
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

type ReservationWithStatusOptions = {
  status: ReservationStatus
} & Partial<{
  uuid: ReservationUuid
  courtUuid: CourtUuid
  customer: Customer
  payment: Payment
  /** YYYY-MM-DD */
  day: string
  expiresAt: Date
}>

/** A stored reservation from 10:00 to 11:00 in the given status; the rest is random if not given. */
export const getReservationWithStatus = ({
  status,
  uuid = newUuid<ReservationUuid>(),
  courtUuid = newUuid<CourtUuid>(),
  customer = getCustomer(),
  payment = getPayment(),
  day = getRandomDay(),
  expiresAt = faker.date.future(),
}: ReservationWithStatusOptions): Reservation =>
  Reservation.restore(
    uuid,
    courtUuid,
    customer,
    payment,
    getReservationDate({ day, time: '10:00' }),
    getReservationDate({ day, time: '11:00' }),
    expiresAt,
    status,
  )
