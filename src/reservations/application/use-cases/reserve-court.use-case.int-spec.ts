import { createMock } from '@golevelup/ts-vitest'
import type { TestingModule } from '@nestjs/testing'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { createTestModule } from '../../../../test/integration/test-module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationOverlapError } from '../../domain/court/reservation-overlap.error.js'
import { Weekday } from '../../domain/court/week-day.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { getCourt, getOperatingInterval } from '../../testing/court.fixtures.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { PaymentGatewayPort } from '../ports/payment-gateway.port.js'
import { ReserveCourtUseCase } from './reserve-court.use-case.js'

// A Monday, so the reservation falls on the interval's weekday.
const MONDAY = '2026-11-16'

describe('ReserveCourtUseCase', () => {
  // Only empties the tables before each test: the use case uses the module's pool.
  useTestDatabase()
  let moduleRef: TestingModule
  let useCase: ReserveCourtUseCase
  let courtRepository: CourtRepository

  const paymentGateway = createMock<PaymentGatewayPort>()

  beforeAll(async () => {
    moduleRef = await createTestModule(
      [ReservationsModule],
      [{ provide: PaymentGatewayPort, useValue: paymentGateway }],
    )
    useCase = moduleRef.get(ReserveCourtUseCase)
    courtRepository = moduleRef.get(CourtRepository)
  })

  beforeEach(() => {
    paymentGateway.createPayment.mockImplementation(async () => ({
      checkoutId: getCheckoutId(),
      checkoutUrl: 'https://checkout.example.com/pay',
    }))
  })

  afterAll(async () => {
    await moduleRef.close()
  })

  // TODO: setup pattern
  const saveMondayCourt = async () => {
    const court = getCourt({
      operatingIntervals: [
        getOperatingInterval({
          weekDay: Weekday.MONDAY,
          start: '09:00',
          end: '21:00',
        }),
      ],
    })
    await courtRepository.save(court)
    return court
  }

  it('should save the reservation in the court', async () => {
    const court = await saveMondayCourt()

    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${MONDAY}T10:00` }),
    })

    const found = await courtRepository.findByUuid(court.uuid)
    expect(found?.activeAndPendingReservations).toHaveLength(1)
  })

  it('should save the checkout id returned by the payment gateway in the payment', async () => {
    const court = await saveMondayCourt()
    const checkoutId = getCheckoutId()
    paymentGateway.createPayment.mockResolvedValueOnce({
      checkoutId,
      checkoutUrl: 'https://checkout.example.com/pay',
    })

    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${MONDAY}T10:00` }),
    })

    const found = await courtRepository.findByUuid(court.uuid)
    const [reservation] = found?.activeAndPendingReservations ?? []
    expect(reservation.payment.checkoutId).toBe(checkoutId)
  })

  it('should fail for a court that does not exist', async () => {
    await expect(
      useCase.execute({
        courtUuid: newUuid<CourtUuid>(),
        ...getReserveCourtBody({ startTime: `${MONDAY}T10:00` }),
      }),
    ).rejects.toThrow(CourtNotFoundError)
  })

  it('should let only one of two simultaneous reservations of the same slot in', async () => {
    const court = await saveMondayCourt()
    const reserveTheSlot = () =>
      useCase.execute({
        courtUuid: court.uuid,
        ...getReserveCourtBody({ startTime: `${MONDAY}T10:00` }),
      })
    // Not a mock: the real read plus a pause, so that without the lock both
    // calls read the court before either saves. Otherwise the first call can
    // finish before the second starts, and the test passes without the lock.
    const findByUuid = courtRepository.findByUuid.bind(courtRepository)
    const slowRead = vi
      .spyOn(courtRepository, 'findByUuid')
      .mockImplementation(async (uuid) => {
        const found = await findByUuid(uuid)
        await new Promise((resolve) => setTimeout(resolve, 200))
        return found
      })

    const results = await Promise.allSettled([
      reserveTheSlot(),
      reserveTheSlot(),
    ])
    slowRead.mockRestore()

    const rejected = results.filter((result) => result.status === 'rejected')
    expect(rejected).toHaveLength(1)
    expect(rejected[0].reason).toBeInstanceOf(ReservationOverlapError)
    const found = await courtRepository.findByUuid(court.uuid)
    expect(found?.activeAndPendingReservations).toHaveLength(1)
  })
})
