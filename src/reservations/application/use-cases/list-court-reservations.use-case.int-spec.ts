import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { testEnvironmentVariables } from '../../../../test/test-environment.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { ListCourtReservationsUseCase } from './list-court-reservations.use-case.js'

const TODAY = '2027-03-15'
const OTHER_DAY = '2027-03-16'

describe('ListCourtReservationsUseCase', () => {
  useTestDatabase()
  let useCase: ListCourtReservationsUseCase
  let courtRepository: CourtRepository

  const testModule = useTestModule([ReservationsModule])

  beforeAll(() => {
    useCase = testModule.moduleRef.get(ListCourtReservationsUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
  })

  beforeEach(() => {
    vi.spyOn(Temporal.Now, 'plainDateISO').mockReturnValue(
      Temporal.PlainDate.from(TODAY),
    )
  })

  const saveCourtWithReservationsTodayAndOtherDay = async () => {
    const court = buildCourt()
      .withReservation({
        day: TODAY,
        start: '10:00',
        end: '11:00',
      })
      .withReservation({
        day: OTHER_DAY,
        start: '10:00',
        end: '11:00',
      })
      .build()
    await courtRepository.save(court)
    const [todayReservation, otherDayReservation] = court.activeAndPendingReservations
    return {
      court,
      todayReservation,
      otherDayReservation,
    }
  }

  describe('when executing', () => {
    it('should list the reservations of the given day', async () => {
      const {
        court,
        otherDayReservation,
      } = await saveCourtWithReservationsTodayAndOtherDay()

      const reservations = await useCase.execute({
        uuid: court.uuid,
        day: OTHER_DAY,
      })

      expect(reservations.map((r) => r.uuid)).toEqual([
        otherDayReservation.uuid,
      ])
    })

    it('should list the reservations of today in the club\'s local time when no day is given', async () => {
      const {
        court,
        todayReservation,
      } = await saveCourtWithReservationsTodayAndOtherDay()

      const reservations = await useCase.execute({ uuid: court.uuid })

      expect(reservations.map((r) => r.uuid)).toEqual([todayReservation.uuid])
      expect(Temporal.Now.plainDateISO).toHaveBeenCalledExactlyOnceWith(
        testEnvironmentVariables.LOCAL_TIME_ZONE,
      )
    })
  })
})
