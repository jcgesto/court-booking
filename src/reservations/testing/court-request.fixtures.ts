import { faker } from '@faker-js/faker'
import { Sport } from '../domain/court/sport.enum.js'
import { Weekday } from '../domain/court/week-day.enum.js'
import type { CreateEmptyCourtBody } from '../presentation/http/create-empty-court.schema.js'
import type { ReserveCourtBody } from '../presentation/http/reserve-court.schema.js'
import { getRandomDay } from './reservation-date.fixtures.js'

/** A valid body for POST /court; anything not given is random. */
export const getCreateCourtBody = ({
  name = faker.string.alpha({ length: {
    min: 1,
    max: 20,
  } }),
  sport = faker.helpers.enumValue(Sport),
  costPerSlot = faker.number.int({
    min: 1,
    max: 5000,
  }),
  operatingIntervals = [
    {
      weekDay: faker.helpers.enumValue(Weekday),
      start: '09:00:00',
      end: '21:00:00',
    },
  ],
}: Partial<CreateEmptyCourtBody> = {}): CreateEmptyCourtBody => ({
  name,
  sport,
  costPerSlot,
  operatingIntervals,
})

/** A valid body for POST /court/:courtUuid/reservation; anything not given is random. */
export const getReserveCourtBody = ({
  startTime = `${getRandomDay()}T10:00`,
  endTime = `${startTime.slice(0, 10)}T11:00`,
  customer = {
    fullName: faker.person.fullName(),
    email: faker.internet.email({ provider: 'example.com' }).toLowerCase(),
    phoneNumber: faker.string.numeric(9),
  },
}: Partial<ReserveCourtBody> = {}): ReserveCourtBody => ({
  startTime,
  endTime,
  customer,
})
