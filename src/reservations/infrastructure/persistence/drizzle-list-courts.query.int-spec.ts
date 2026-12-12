import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { DrizzleListCourtsQuery } from './drizzle-list-courts.query.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { buildCourt } from '../../testing/builders/court.builder.js'

describe('DrizzleListCourtsQuery', () => {
  const db = useTestDatabase()
  const drizzleTransactionManager = new DrizzleTransactionManager(db)
  const adapter = new DrizzleListCourtsQuery(drizzleTransactionManager)
  const drizzleCourtRepository = new DrizzleCourtRepository(
    drizzleTransactionManager,
  )

  describe('when executing', () => {
    it('should return the uuid, name and sport of a stored court', async () => {
      const court = buildCourt().build()
      await drizzleCourtRepository.save(court)

      const courts = await adapter.execute()

      expect(courts).toEqual([
        {
          uuid: court.uuid,
          name: court.name,
          sport: court.sport,
        },
      ])
    })

    it('should return the courts ordered by name', async () => {
      for (const name of ['Court B', 'Court C', 'Court A']) {
        await drizzleCourtRepository.save(buildCourt({ name }).build())
      }

      const courts = await adapter.execute()

      expect(courts.map((court) => court.name)).toEqual([
        'Court A',
        'Court B',
        'Court C',
      ])
    })

    it('should return no courts when none is stored', async () => {
      const courts = await adapter.execute()

      expect(courts).toEqual([])
    })
  })
})
