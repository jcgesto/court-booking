import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { OperatingHoursInconsistentWithSlotDurationError } from '../../domain/court/operating-hours-inconsistent-with-slot-duration.error.js'
import { Weekday } from '../../domain/court/week-day.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { getCreateCourtBody } from '../../testing/court-request.fixtures.js'
import { CreateEmptyCourtUseCase } from './create-empty-court.use-case.js'

describe('CreateEmptyCourtUseCase', () => {
  const db = useTestDatabase()
  let useCase: CreateEmptyCourtUseCase

  const testModule = useTestModule([ReservationsModule])

  beforeAll(() => {
    useCase = testModule.moduleRef.get(CreateEmptyCourtUseCase)
  })

  it('should throw OperatingHoursInconsistentWithSlotDurationError and save nothing for hours off the current slot duration', async () => {
    const start = '09:15:00'
    const end = '21:00:00'

    await expect(
      useCase.execute(
        getCreateCourtBody({
          operatingIntervals: [
            {
              weekDay: Weekday.MONDAY,
              start,
              end,
            },
          ],
        }),
      ),
    ).rejects.toThrow(
      new OperatingHoursInconsistentWithSlotDurationError(start, end, 30),
    )

    const courts = await db.query.court.findMany()
    expect(courts).toHaveLength(0)
  })

  it('should save a court whose hours are on the current slot duration', async () => {
    await useCase.execute(
      getCreateCourtBody({
        operatingIntervals: [
          {
            weekDay: Weekday.MONDAY,
            start: '09:30:00',
            end: '21:30:00',
          },
        ],
      }),
    )

    const courts = await db.query.court.findMany()
    expect(courts).toHaveLength(1)
  })
})
