import { faker } from '@faker-js/faker'
import { ReservationDate } from '../domain/shared/reservation-date.value-object.js'

/** A random future day as YYYY-MM-DD. */
export const getRandomDay = (): string =>
  faker.date.future().toISOString().slice(0, 10)

type ReservationDateOptions = {
  /** HH:mm */
  time: string
} & Partial<{
  /** YYYY-MM-DD */
  day: string
}>

/** A reservation date at `time`; the day is random if not given. */
export const getReservationDate = ({
  time,
  day = getRandomDay(),
}: ReservationDateOptions): ReservationDate =>
  ReservationDate.create(`${day}T${time}`)
