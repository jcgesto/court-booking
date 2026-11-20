import { z } from 'zod'
import { Sport } from '../../domain/court/sport.enum.js'
import { Weekday } from '../../domain/court/week-day.enum.js'

export const createEmptyCourtSchema = z.strictObject({
  name: z.string().min(1).max(20),
  sport: z.enum(Sport),
  costPerSlot: z.int().min(1),
  operatingIntervals: z.array(
    z.object({
      weekDay: z.enum(Weekday),
      start: z.string(),
      end: z.string(),
    }),
  ),
})

export type CreateEmptyCourtBody = z.infer<typeof createEmptyCourtSchema>
