import { faker } from '@faker-js/faker'
import { Sport } from '../domain/court/sport.enum.js'
import { Weekday } from '../domain/court/week-day.enum.js'
import type { CreateEmptyCourtBody } from '../presentation/http/create-empty-court.schema.js'

/** A valid body for POST /court; anything not given is random. */
export const getCreateCourtBody = ({
  name = faker.string.alpha({ length: { min: 1, max: 20 } }),
  sport = faker.helpers.enumValue(Sport),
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
  operatingIntervals,
})
