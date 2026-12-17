import { z } from 'zod'
import { reserveCourtSchema } from './reserve-court.schema.js'

export const reserveCourtAtDeskSchema = reserveCourtSchema.extend({
  amountInCents: z.int().optional(),
})

export type ReserveCourtAtDeskBody = z.infer<typeof reserveCourtAtDeskSchema>
