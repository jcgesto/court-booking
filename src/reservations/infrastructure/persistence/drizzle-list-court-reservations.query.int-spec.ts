import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { DrizzleTransactionManager } from '../../../shared/infrastructure/database/drizzle-transaction.manager.js'
import { DrizzleListCourtReservationsQuery } from './drizzle-list-court-reservations.query.js'
import { DrizzleCourtRepository } from './drizzle-court.repository.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'

describe('DrizzleListCourtReservationsQuery', () => {
  const db = useTestDatabase()
  const drizzleTransactionManager = new DrizzleTransactionManager(db)
  const adapter = new DrizzleListCourtReservationsQuery(
    drizzleTransactionManager,
  )
  const drizzleCourtRepository = new DrizzleCourtRepository(
    drizzleTransactionManager,
  )

  const DAY = '2027-03-15'
  const day = Temporal.PlainDate.from(DAY)

  describe('when executing', () => {
    it('should return the uuid, start and end of a reservation of the day as local date-times', async () => {
      const court = buildCourt()
        .withReservation({
          day: DAY,
          start: '10:00',
          end: '11:30',
        })
        .build()
      await drizzleCourtRepository.save(court)
      const [reservation] = court.activeAndPendingReservations

      const [listed] = await adapter.execute({
        uuid: court.uuid,
        day,
      })

      expect(listed.uuid).toBe(reservation.uuid)
      expect(listed.startTime).toBeInstanceOf(Temporal.PlainDateTime)
      expect(listed.startTime.toString()).toBe('2027-03-15T10:00:00')
      expect(listed.endTime).toBeInstanceOf(Temporal.PlainDateTime)
      expect(listed.endTime.toString()).toBe('2027-03-15T11:30:00')
    })

    it('should return the reservations at the very start and end of the day, and not those of the days around it', async () => {
      const court = buildCourt()
        .withReservation({
          day: '2027-03-14',
          start: '23:00',
          end: '23:30',
        })
        .withReservation({
          day: DAY,
          start: '00:00',
          end: '00:30',
        })
        .withReservation({
          day: DAY,
          start: '23:00',
          end: '23:30',
        })
        .withReservation({
          day: '2027-03-16',
          start: '00:00',
          end: '00:30',
        })
        .build()
      await drizzleCourtRepository.save(court)

      const listed = await adapter.execute({
        uuid: court.uuid,
        day,
      })

      expect(listed.map((r) => r.startTime.toString())).toEqual([
        '2027-03-15T00:00:00',
        '2027-03-15T23:00:00',
      ])
    })

    it('should return the reservations ordered by start time', async () => {
      const court = buildCourt()
        .withReservation({
          day: DAY,
          start: '18:00',
          end: '19:00',
        })
        .withReservation({
          day: DAY,
          start: '09:00',
          end: '10:00',
        })
        .withReservation({
          day: DAY,
          start: '12:00',
          end: '13:00',
        })
        .build()
      await drizzleCourtRepository.save(court)

      const listed = await adapter.execute({
        uuid: court.uuid,
        day,
      })

      expect(listed.map((r) => r.startTime.toString())).toEqual([
        '2027-03-15T09:00:00',
        '2027-03-15T12:00:00',
        '2027-03-15T18:00:00',
      ])
    })

    it.each([
      ReservationStatus.PENDING,
      ReservationStatus.ACTIVE,
      ReservationStatus.COMPLETED,
    ])('should return a %s reservation', async (status) => {
      const court = buildCourt()
        .withReservation({
          day: DAY,
          start: '10:00',
          end: '11:00',
          status,
        })
        .build()
      await drizzleCourtRepository.save(court)

      const listed = await adapter.execute({
        uuid: court.uuid,
        day,
      })

      expect(listed).toHaveLength(1)
    })

    it.each([ReservationStatus.CANCELED, ReservationStatus.EXPIRED])(
      'should not return a %s reservation',
      async (status) => {
        const court = buildCourt()
          .withReservation({
            day: DAY,
            start: '10:00',
            end: '11:00',
            status,
          })
          .build()
        await drizzleCourtRepository.save(court)

        const listed = await adapter.execute({
          uuid: court.uuid,
          day,
        })

        expect(listed).toEqual([])
      },
    )

    it('should not return the reservations of another court', async () => {
      const court = buildCourt().build()
      const otherCourt = buildCourt()
        .withReservation({
          day: DAY,
          start: '10:00',
          end: '11:00',
        })
        .build()
      await drizzleCourtRepository.save(court)
      await drizzleCourtRepository.save(otherCourt)

      const listed = await adapter.execute({
        uuid: court.uuid,
        day,
      })

      expect(listed).toEqual([])
    })
  })
})
