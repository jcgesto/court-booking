import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../database/drizzle-transaction.manager.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import {
  getCheckoutId,
  getGatewayPaymentId,
} from '../../testing/payment.fixtures.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'

describe('DrizzleCourtRepository', () => {
  const db = useTestDatabase()
  const repository = new DrizzleCourtRepository(
    new DrizzleTransactionManager(db),
  )

  describe('when saving and finding a court', () => {
    it('should find a saved court with its operating intervals', async () => {
      const court = buildCourt().build()

      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      expect(found?.uuid).toBe(court.uuid)
      expect(found?.name).toBe(court.name)
      expect(found?.sport).toBe(court.sport)
      expect(found?.costPerSlot).toBe(court.costPerSlot)
      expect(found?.operatingIntervals).toEqual(court.operatingIntervals)
      expect(found?.activeAndPendingReservations).toEqual([])
    })

    it('should find a saved court with its reservations, their customers and payments', async () => {
      const court = buildCourt()
        .withReservation({ day: '2026-11-16', start: '10:00', end: '11:30' })
        .build()
      const [reservation] = court.activeAndPendingReservations

      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      const [foundReservation] = found?.activeAndPendingReservations ?? []
      expect(foundReservation.uuid).toBe(reservation.uuid)
      expect(foundReservation.status).toBe(ReservationStatus.PENDING)
      expect(foundReservation.startTime.value.toString()).toBe(
        '2026-11-16T10:00:00',
      )
      expect(foundReservation.endTime.value.toString()).toBe(
        '2026-11-16T11:30:00',
      )
      expect(foundReservation.customer.uuid).toBe(reservation.customer.uuid)
      expect(foundReservation.customer.email.value).toBe(
        reservation.customer.email.value,
      )
      expect(foundReservation.payment.uuid).toBe(reservation.payment.uuid)
      expect(foundReservation.payment.amount).toBe(reservation.payment.amount)
      expect(foundReservation.payment.status).toBe(reservation.payment.status)
      expect(foundReservation.payment.checkoutId).toBeNull()
      expect(foundReservation.payment.gatewayPaymentId).toBeNull()
    })

    it('should find the gateway payment id of a saved payment', async () => {
      const gatewayPaymentId = getGatewayPaymentId()
      const court = buildCourt()
        .withReservation(
          buildReservation({ status: ReservationStatus.ACTIVE }).withPayment({
            status: PaymentStatus.COMPLETED,
            checkoutId: getCheckoutId(),
            gatewayPaymentId,
          }),
        )
        .build()

      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      const [foundReservation] = found?.activeAndPendingReservations ?? []
      expect(foundReservation.payment.gatewayPaymentId).toBe(gatewayPaymentId)
    })

    it('should update the checkout id of a payment already saved', async () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations
      await repository.save(court)
      const checkoutId = getCheckoutId()

      court.assignReservationCheckoutId(reservation.uuid, checkoutId)
      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      const [foundReservation] = found?.activeAndPendingReservations ?? []
      expect(foundReservation.payment.checkoutId).toBe(checkoutId)
    })

    it('should not load reservations that are no longer active or pending', async () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations
      await repository.save(court)

      court.expireReservation(reservation.uuid)
      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      expect(found?.activeAndPendingReservations).toEqual([])
    })

    it('should return null for a court that does not exist', async () => {
      const found = await repository.findByUuid(newUuid<CourtUuid>())

      expect(found).toBeNull()
    })
  })

  describe('when finding a court by the uuid of one of its reservations', () => {
    it('should find the court with all its reservations, not only the one searched for', async () => {
      const court = buildCourt()
        .withReservation({ start: '10:00', end: '11:00' })
        .withReservation({ start: '12:00', end: '13:00' })
        .build()
      const [searched, other] = court.activeAndPendingReservations
      await repository.save(court)

      const found = await repository.findByReservationUuid(searched.uuid)

      expect(found?.uuid).toBe(court.uuid)
      expect(
        found?.activeAndPendingReservations.map((r) => r.uuid).toSorted(),
      ).toEqual([searched.uuid, other.uuid].toSorted())
    })

    it('should find the court of an expired reservation, without loading that reservation', async () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations
      await repository.save(court)

      court.expireReservation(reservation.uuid)
      await repository.save(court)
      const found = await repository.findByReservationUuid(reservation.uuid)

      expect(found?.uuid).toBe(court.uuid)
      expect(found?.activeAndPendingReservations).toEqual([])
    })

    it('should return null for a reservation uuid that does not exist', async () => {
      await repository.save(buildCourt().withReservation().build())

      const found =
        await repository.findByReservationUuid(newUuid<ReservationUuid>())

      expect(found).toBeNull()
    })
  })

  describe('when checking whether a name is taken', () => {
    it('should report a name that is taken', async () => {
      const court = buildCourt().build()
      await repository.save(court)

      expect(await repository.existsByName(court.name)).toBe(true)
    })

    it('should report a name that is free', async () => {
      expect(await repository.existsByName('Free name')).toBe(false)
    })
  })
})
