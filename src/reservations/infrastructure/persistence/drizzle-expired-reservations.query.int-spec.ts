import { faker } from '@faker-js/faker'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { DrizzleExpiredReservationsQuery } from './drizzle-expired-reservations.query.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { DrizzlePaymentRepository } from './drizzle-payment.repository.js'
import { Court } from '../../domain/court/court.entity.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'

describe('DrizzleExpiredReservationsQuery', () => {
  const db = useTestDatabase()
  const transactions = new DrizzleTransactionManager(db)
  const adapter = new DrizzleExpiredReservationsQuery(transactions)
  const courtRepository = new DrizzleCourtRepository(transactions)
  const paymentRepository = new DrizzlePaymentRepository(transactions)

  const saveCourtWithPayments = async (
    court: Court,
    checkoutId: string | null = null,
  ): Promise<void> => {
    await courtRepository.save(court)
    for (const reservation of court.activeAndPendingReservations) {
      await paymentRepository.save(
        buildPayment({
          reservationUuid: reservation.uuid,
          checkoutId,
        }).build(),
      )
    }
  }

  describe('when executing', () => {
    it('should return the pending reservations whose hold has passed, with their court and checkout id', async () => {
      const checkoutId = getCheckoutId()
      const court = buildCourt()
        .withReservation({ expiresAt: faker.date.recent() })
        .build()
      await saveCourtWithPayments(court, checkoutId)
      const [reservation] = court.activeAndPendingReservations

      const expired = await adapter.execute()

      expect(expired).toEqual([
        {
          reservationUuid: reservation.uuid,
          courtUuid: court.uuid,
          checkoutId,
        },
      ])
    })

    it('should return a null checkout id for a reservation without a checkout session', async () => {
      const court = buildCourt()
        .withReservation({ expiresAt: faker.date.recent() })
        .build()
      await saveCourtWithPayments(court)
      const [reservation] = court.activeAndPendingReservations

      const expired = await adapter.execute()

      expect(expired).toEqual([
        {
          reservationUuid: reservation.uuid,
          courtUuid: court.uuid,
          checkoutId: null,
        },
      ])
    })

    it('should not return the pending reservations whose hold has not passed', async () => {
      const court = buildCourt()
        .withReservation({ expiresAt: faker.date.soon() })
        .build()
      await saveCourtWithPayments(court)

      const expired = await adapter.execute()

      expect(expired).toEqual([])
    })

    it('should return only the expired reservation of a court that also has others', async () => {
      const court = buildCourt()
        .withReservation({
          start: '10:00',
          end: '11:00',
          expiresAt: faker.date.recent(),
        })
        .withReservation({
          start: '12:00',
          end: '13:00',
          expiresAt: faker.date.soon(),
        })
        .withReservation({
          start: '14:00',
          end: '15:00',
          status: ReservationStatus.ACTIVE,
          expiresAt: faker.date.recent(),
        })
        .build()
      await saveCourtWithPayments(court)
      const [expiredReservation] = court.activeAndPendingReservations

      const expired = await adapter.execute()

      expect(expired.map((r) => r.reservationUuid)).toEqual([
        expiredReservation.uuid,
      ])
    })

    it('should not return an active reservation without an expiration', async () => {
      const court = buildCourt()
        .withReservation({
          status: ReservationStatus.ACTIVE,
          expiresAt: null,
        })
        .build()
      await saveCourtWithPayments(court)

      const expired = await adapter.execute()

      expect(expired).toEqual([])
    })

    it('should not return the reservations that are no longer pending', async () => {
      const court = buildCourt()
        .withReservation({
          status: ReservationStatus.CANCELED,
          expiresAt: faker.date.recent(),
        })
        .build()
      await saveCourtWithPayments(court)

      const expired = await adapter.execute()

      expect(expired).toEqual([])
    })
  })
})
