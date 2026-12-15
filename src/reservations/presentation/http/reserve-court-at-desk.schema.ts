import { z } from 'zod'
import { reserveCourtSchema } from './reserve-court.schema.js'

/** Only the shape is checked here: that the amount is not negative is a rule of the domain. */
export const reserveCourtAtDeskSchema = reserveCourtSchema.extend({
  amountInCents: z.int().optional(),
})

export type ReserveCourtAtDeskBody = z.infer<typeof reserveCourtAtDeskSchema>
