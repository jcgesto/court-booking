import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import {
  getCheckoutId,
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { DrizzlePaymentRepository } from './drizzle-payment.repository.js'

describe('DrizzlePaymentRepository', () => {
  const db = useTestDatabase()
  const transactions = new DrizzleTransactionManager(db)
  const repository = new DrizzlePaymentRepository(transactions)
  const courtRepository = new DrizzleCourtRepository(transactions)

  const saveReservation = async (): Promise<ReservationUuid> => {
    const court = buildCourt().withReservation().build()
    await courtRepository.save(court)
    const [reservation] = court.activeAndPendingReservations
    return reservation.uuid
  }

  describe('when saving and finding a payment by its reservation', () => {
    it('should find a saved payment with all its fields', async () => {
      const reservationUuid = await saveReservation()
      const payment = buildPayment({
        reservationUuid,
        channel: PaymentChannel.DESK,
        status: PaymentStatus.REFUND_REQUESTED,
        checkoutId: getCheckoutId(),
        gatewayPaymentId: getGatewayPaymentId(),
        gatewayRefundId: getGatewayRefundId(),
      }).build()

      await repository.save(payment)
      const found = await repository.findByReservationUuid(reservationUuid)

      expect(found?.uuid).toBe(payment.uuid)
      expect(found?.reservationUuid).toBe(reservationUuid)
      expect(found?.amount).toBe(payment.amount)
      expect(found?.channel).toBe(PaymentChannel.DESK)
      expect(found?.status).toBe(payment.status)
      expect(found?.checkoutId).toBe(payment.checkoutId)
      expect(found?.gatewayPaymentId).toBe(payment.gatewayPaymentId)
      expect(found?.gatewayRefundId).toBe(payment.gatewayRefundId)
    })

    it('should update a payment already saved', async () => {
      const reservationUuid = await saveReservation()
      const payment = buildPayment({ reservationUuid }).build()
      await repository.save(payment)
      const checkoutId = getCheckoutId()

      payment.assignCheckoutId(checkoutId)
      await repository.save(payment)
      const found = await repository.findByReservationUuid(reservationUuid)

      expect(found?.uuid).toBe(payment.uuid)
      expect(found?.checkoutId).toBe(checkoutId)
    })

    it('should return null for a reservation without a payment', async () => {
      const found = await repository.findByReservationUuid(newUuid<ReservationUuid>())

      expect(found).toBeNull()
    })
  })
})
