import { newUuid } from '../../../shared/domain/uuid.type.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { getCustomer } from '../../testing/customer.fixtures.js'
import { createReservationConfirmedMessage } from './reservation-confirmed-message.type.js'

describe('createReservationConfirmedMessage', () => {
  it('should take the customer, the court, the time and the payment of the reservation, with the token and the deadline given', () => {
    const reservationUuid = newUuid<ReservationUuid>()
    const customer = getCustomer()
    const court = buildCourt()
      .withReservation({
        uuid: reservationUuid,
        customer,
        day: '2026-11-16',
        start: '10:00',
        end: '11:00',
        status: ReservationStatus.ACTIVE,
      })
      .build()
    const payment = buildPayment({
      reservationUuid,
      amount: 1500,
      channel: PaymentChannel.DESK,
      status: PaymentStatus.COMPLETED,
    }).build()

    const message = createReservationConfirmedMessage(
      court,
      reservationUuid,
      payment,
      'made-up-token',
      24,
    )

    expect(message).toEqual({
      customerName: customer.fullName,
      customerEmail: customer.email.value,
      courtUuid: court.uuid,
      courtName: court.name,
      reservationUuid,
      start: Temporal.PlainDateTime.from('2026-11-16T10:00'),
      end: Temporal.PlainDateTime.from('2026-11-16T11:00'),
      amountInCents: 1500,
      paymentChannel: PaymentChannel.DESK,
      cancellationDeadlineInHours: 24,
      accessToken: 'made-up-token',
    })
  })
})
