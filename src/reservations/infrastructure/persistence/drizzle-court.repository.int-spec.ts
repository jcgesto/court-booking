import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../database/drizzle-transaction.manager.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Weekday } from '../../domain/court/week-day.enum.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { getCourt, getOperatingInterval } from '../../testing/court.fixtures.js'
import { getCustomer } from '../../testing/customer.fixtures.js'
import { getReservationRange } from '../../testing/reservation-range.fixtures.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'

// A Monday, so the reservation falls on the interval's weekday.
const MONDAY = '2026-11-16'

describe('DrizzleCourtRepository', () => {
  const db = useTestDatabase()
  const repository = new DrizzleCourtRepository(
    new DrizzleTransactionManager(db),
  )

  const getMondayCourt = () =>
    getCourt({
      operatingIntervals: [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ],
    })

  describe('when saving and finding a court', () => {
    it('should find a saved court with its operating intervals', async () => {
      const court = getMondayCourt()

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
      const court = getMondayCourt()
      court.reserveCourt(
        getCustomer(),
        getReservationRange({ day: MONDAY, start: '10:00', end: '11:30' }),
      )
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
    })

    it('should update the checkout id of a payment already saved', async () => {
      const court = getMondayCourt()
      const reservation = court.reserveCourt(
        getCustomer(),
        getReservationRange({ day: MONDAY, start: '10:00', end: '11:00' }),
      )
      await repository.save(court)
      const checkoutId = getCheckoutId()

      court.assignReservationCheckoutId(reservation.uuid, checkoutId)
      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      const [foundReservation] = found?.activeAndPendingReservations ?? []
      expect(foundReservation.payment.checkoutId).toBe(checkoutId)
    })

    it('should not load reservations that are no longer active or pending', async () => {
      const court = getMondayCourt()
      court.reserveCourt(
        getCustomer(),
        getReservationRange({ day: MONDAY, start: '10:00', end: '11:00' }),
      )
      const [reservation] = court.activeAndPendingReservations
      await repository.save(court)

      reservation.cancel()
      await repository.save(court)
      const found = await repository.findByUuid(court.uuid)

      expect(found?.activeAndPendingReservations).toEqual([])
    })

    it('should return null for a court that does not exist', async () => {
      const found = await repository.findByUuid(newUuid<CourtUuid>())

      expect(found).toBeNull()
    })
  })

  describe('when checking whether a name is taken', () => {
    it('should report a name that is taken', async () => {
      const court = getMondayCourt()
      await repository.save(court)

      expect(await repository.existsByName(court.name)).toBe(true)
    })

    it('should report a name that is free', async () => {
      expect(await repository.existsByName('Free name')).toBe(false)
    })
  })
})
