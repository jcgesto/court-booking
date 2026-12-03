import { z } from 'zod'

export const listCourtReservationsSchema = z.strictObject({
  day: z.iso.date({ error: 'Expected format is YYYY-MM-DD' }).optional(),
})

export type ListCourtReservationsParams = z.infer<
  typeof listCourtReservationsSchema
>
