import type { Court } from '../../domain/court/court.entity.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { Payment } from '../../domain/payment/payment.entity.js'
import type { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export interface ReservationConfirmedMessage {
  customerName: string
  customerEmail: string
  courtUuid: CourtUuid
  courtName: string
  reservationUuid: ReservationUuid
  start: Temporal.PlainDateTime
  end: Temporal.PlainDateTime
  amountInCents: number
  paymentChannel: PaymentChannel
  cancellationDeadlineInHours: number
  accessToken: string
}

/**
 * Builds the message that tells the customer their reservation is confirmed. It only reads its arguments.
 * @param court the court that holds the reservation.
 * @param accessToken the reservation's access token in clear, as it was just issued.
 * @param cancellationDeadlineInHours how many hours before the reservation starts the customer can still cancel it.
 */
export const createReservationConfirmedMessage = (
  court: Court,
  reservationUuid: ReservationUuid,
  payment: Payment,
  accessToken: string,
  cancellationDeadlineInHours: number,
): ReservationConfirmedMessage => {
  const reservation = court.findReservation(reservationUuid)

  return {
    customerName: reservation.customer.fullName,
    customerEmail: reservation.customer.email.value,
    courtUuid: court.uuid,
    courtName: court.name,
    reservationUuid: reservation.uuid,
    start: reservation.startTime.value,
    end: reservation.endTime.value,
    amountInCents: payment.amount,
    paymentChannel: payment.channel,
    cancellationDeadlineInHours,
    accessToken,
  }
}
