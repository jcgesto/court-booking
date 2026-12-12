import { createHash } from 'node:crypto'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { DrizzleReservationAccessTokenStore } from './drizzle-reservation-access-token.store.js'

describe('DrizzleReservationAccessTokenStore', () => {
  const db = useTestDatabase()
  const transactions = new DrizzleTransactionManager(db)
  const store = new DrizzleReservationAccessTokenStore(transactions)
  const courtRepository = new DrizzleCourtRepository(transactions)

  const saveReservation = async (): Promise<ReservationUuid> => {
    const court = buildCourt().withReservation().build()
    await courtRepository.save(court)
    const [reservation] = court.activeAndPendingReservations
    return reservation.uuid
  }

  const findStoredHashes = () => db.query.reservationAccessToken.findMany()

  describe('when issuing a token', () => {
    it('should store only the SHA-256 of the token', async () => {
      const reservationUuid = await saveReservation()

      const token = await store.issue(reservationUuid)

      const storedHashes = await findStoredHashes()
      expect(storedHashes).toEqual([
        expect.objectContaining({
          reservationUuid,
          tokenHash: createHash('sha256').update(token).digest('hex'),
        }),
      ])
    })

    it('should issue a different token each time', async () => {
      const reservationUuid = await saveReservation()

      const first = await store.issue(reservationUuid)
      const second = await store.issue(reservationUuid)

      expect(second).not.toBe(first)
    })

    it('should keep a single token per reservation', async () => {
      const reservationUuid = await saveReservation()

      await store.issue(reservationUuid)
      await store.issue(reservationUuid)

      const storedHashes = await findStoredHashes()
      expect(storedHashes).toHaveLength(1)
    })
  })

  describe('when verifying a token', () => {
    it('should accept the current token of the reservation', async () => {
      const reservationUuid = await saveReservation()
      const token = await store.issue(reservationUuid)

      const isValid = await store.verify(reservationUuid, token)
      expect(isValid).toBe(true)
    })

    it('should reject a token replaced by a newer one', async () => {
      const reservationUuid = await saveReservation()
      const replaced = await store.issue(reservationUuid)
      await store.issue(reservationUuid)

      const isValid = await store.verify(reservationUuid, replaced)
      expect(isValid).toBe(false)
    })

    it('should reject the token of another reservation', async () => {
      const reservationUuid = await saveReservation()
      await store.issue(reservationUuid)
      const otherReservationUuid = await saveReservation()
      const otherToken = await store.issue(otherReservationUuid)

      const isValid = await store.verify(reservationUuid, otherToken)
      expect(isValid).toBe(false)
    })

    it('should reject the stored hash sent as the token', async () => {
      const reservationUuid = await saveReservation()
      await store.issue(reservationUuid)
      const [{ tokenHash }] = await findStoredHashes()

      const isValid = await store.verify(reservationUuid, tokenHash)
      expect(isValid).toBe(false)
    })

    it('should reject any token for a reservation without one', async () => {
      const otherReservationUuid = await saveReservation()
      const otherToken = await store.issue(otherReservationUuid)

      const isValid = await store.verify(newUuid<ReservationUuid>(), otherToken)
      expect(isValid).toBe(false)
    })
  })
})
