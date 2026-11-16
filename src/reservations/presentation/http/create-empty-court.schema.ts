import { z } from 'zod'
import { Sport } from '../../domain/court/sport.enum.js'

export const createEmptyCourtSchema = z.strictObject({
  name: z.string().min(1).max(20),
  sport: z.enum(Sport),
  operatingIntervals: z.array(
    z.object({
      start: z.string(),
      end: z.string(),
    }),
  ),
})

export type CreateEmptyCourtBody = z.infer<typeof createEmptyCourtSchema>
