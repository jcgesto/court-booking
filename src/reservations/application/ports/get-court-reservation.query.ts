import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'

export interface GetCourtReservationQueryInput {
  courtUuid: CourtUuid
  reservationUuid: ReservationUuid
}

export interface GetCourtReservationQueryResult {
  startTime: Temporal.PlainDateTime
  endTime: Temporal.PlainDateTime
  status: ReservationStatus
  payment: {
    amount: number
    channel: PaymentChannel
    status: PaymentStatus
  }
  customer: {
    fullName: string
    email: string
    phoneNumber: string
  }
}

/** Port that defines the query for a reservation of a court, with its payment and its customer. */
export abstract class GetCourtReservationQuery {
  /** Returns null when the court has no such reservation, or the reservation has no payment. */
  abstract execute(
    input: GetCourtReservationQueryInput,
  ): Promise<GetCourtReservationQueryResult | null>
}
