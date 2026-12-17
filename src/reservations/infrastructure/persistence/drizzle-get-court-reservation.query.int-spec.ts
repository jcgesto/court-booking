import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { DrizzleGetCourtReservationQuery } from './drizzle-get-court-reservation.query.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { DrizzlePaymentRepository } from './drizzle-payment.repository.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'

describe('DrizzleGetCourtReservationQuery', () => {
  const db = useTestDatabase()
  const drizzleTransactionManager = new DrizzleTransactionManager(db)
  const adapter = new DrizzleGetCourtReservationQuery(drizzleTransactionManager)
  const drizzleCourtRepository = new DrizzleCourtRepository(
    drizzleTransactionManager,
  )
  const drizzlePaymentRepository = new DrizzlePaymentRepository(
    drizzleTransactionManager,
  )

  const saveCourtWithReservation = async () => {
    const court = buildCourt()
      .withReservation({
        day: '2027-03-15',
        start: '10:00',
        end: '11:30',
        status: ReservationStatus.ACTIVE,
      })
      .build()
    await drizzleCourtRepository.save(court)
    const [reservation] = court.activeAndPendingReservations
    return {
      court,
      reservation,
    }
  }

  describe('when executing', () => {
    it('should return the reservation with its payment and its customer', async () => {
      const {
        court,
        reservation,
      } = await saveCourtWithReservation()
      await drizzlePaymentRepository.save(
        buildPayment({
          reservationUuid: reservation.uuid,
          amount: 2400,
          channel: PaymentChannel.ONLINE,
          status: PaymentStatus.COMPLETED,
        }).build(),
      )

      const found = await adapter.execute({
        courtUuid: court.uuid,
        reservationUuid: reservation.uuid,
      })

      expect(found?.startTime).toBeInstanceOf(Temporal.PlainDateTime)
      expect(found?.startTime.toString()).toBe('2027-03-15T10:00:00')
      expect(found?.endTime).toBeInstanceOf(Temporal.PlainDateTime)
      expect(found?.endTime.toString()).toBe('2027-03-15T11:30:00')
      expect(found).toMatchObject({
        status: ReservationStatus.ACTIVE,
        payment: {
          amount: 2400,
          channel: PaymentChannel.ONLINE,
          status: PaymentStatus.COMPLETED,
        },
        customer: {
          fullName: reservation.customer.fullName,
          email: reservation.customer.email.value,
          phoneNumber: reservation.customer.phoneNumber.value,
        },
      })
    })

    it('should return the channel of a payment made at the desk', async () => {
      const {
        court,
        reservation,
      } = await saveCourtWithReservation()
      await drizzlePaymentRepository.save(
        buildPayment({
          reservationUuid: reservation.uuid,
          channel: PaymentChannel.DESK,
          status: PaymentStatus.COMPLETED,
        }).build(),
      )

      const found = await adapter.execute({
        courtUuid: court.uuid,
        reservationUuid: reservation.uuid,
      })

      expect(found?.payment.channel).toBe(PaymentChannel.DESK)
    })

    it('should return null for a reservation of another court', async () => {
      const { reservation } = await saveCourtWithReservation()
      await drizzlePaymentRepository.save(
        buildPayment({ reservationUuid: reservation.uuid }).build(),
      )

      const found = await adapter.execute({
        courtUuid: newUuid<CourtUuid>(),
        reservationUuid: reservation.uuid,
      })

      expect(found).toBeNull()
    })

    it('should return null for a reservation without a payment', async () => {
      const {
        court,
        reservation,
      } = await saveCourtWithReservation()

      const found = await adapter.execute({
        courtUuid: court.uuid,
        reservationUuid: reservation.uuid,
      })

      expect(found).toBeNull()
    })
  })
})
