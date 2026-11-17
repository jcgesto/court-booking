import { z } from 'zod'

const reservationDateValidator = z.string().length(16, {
  error: 'Expected format is YYYY-MM-DDTHH:mm',
})

export const reserveCourtSchema = z.strictObject({
  startTime: reservationDateValidator,
  endTime: reservationDateValidator,
  customer: z.object({
    fullName: z.string(),
    email: z.string(),
    phoneNumber: z.string(),
  }),
})

export type ReserveCourtBody = z.infer<typeof reserveCourtSchema>
