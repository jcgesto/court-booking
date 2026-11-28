import { createMock } from '@golevelup/ts-vitest'
import type { TestingModule } from '@nestjs/testing'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { createTestModule } from '../../../../test/integration/test-module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationOverlapError } from '../../domain/court/reservation-overlap.error.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { ReserveCourtUseCase } from './reserve-court.use-case.js'

// The built court is open every day, so any day works.
const DAY = '2026-11-16'

describe('ReserveCourtUseCase', () => {
  // Only empties the tables before each test: the use case uses the module's pool.
  useTestDatabase()
  let moduleRef: TestingModule
  let useCase: ReserveCourtUseCase
  let courtRepository: CourtRepository
  let paymentRepository: PaymentRepository

  const paymentGateway = createMock<PaymentGateway>()

  beforeAll(async () => {
    moduleRef = await createTestModule(
      [ReservationsModule],
      [{ provide: PaymentGateway, useValue: paymentGateway }],
    )
    useCase = moduleRef.get(ReserveCourtUseCase)
    courtRepository = moduleRef.get(CourtRepository)
    paymentRepository = moduleRef.get(PaymentRepository)
  })

  beforeEach(() => {
    paymentGateway.createPayment.mockImplementation(async () => ({
      checkoutId: getCheckoutId(),
      checkoutUrl: 'https://checkout.example.com/pay',
    }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await moduleRef.close()
  })

  const saveCourt = async () => {
    const court = buildCourt().build()
    await courtRepository.save(court)
    return court
  }

  const findReservationOf = async (courtUuid: CourtUuid) => {
    const found = await courtRepository.findByUuid(courtUuid)
    const [reservation] = found?.activeAndPendingReservations ?? []
    return reservation
  }

  it('should save the reservation in the court', async () => {
    const court = await saveCourt()

    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
    })

    const found = await courtRepository.findByUuid(court.uuid)
    expect(found?.activeAndPendingReservations).toHaveLength(1)
  })

  it('should save a registered payment of the reservation for its slots by the cost per slot of the court', async () => {
    const court = await saveCourt()

    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({
        startTime: `${DAY}T10:00`,
        endTime: `${DAY}T11:30`,
      }),
    })

    const reservation = await findReservationOf(court.uuid)
    const payment = await paymentRepository.findByReservationUuid(
      reservation.uuid,
    )
    expect(payment?.status).toBe(PaymentStatus.REGISTERED)
    expect(payment?.amount).toBe(3 * court.costPerSlot)
  })

  it('should save the checkout id returned by the payment gateway in the payment', async () => {
    const court = await saveCourt()
    const checkoutId = getCheckoutId()
    paymentGateway.createPayment.mockResolvedValueOnce({
      checkoutId,
      checkoutUrl: 'https://checkout.example.com/pay',
    })

    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
    })

    const reservation = await findReservationOf(court.uuid)
    const payment = await paymentRepository.findByReservationUuid(
      reservation.uuid,
    )
    expect(payment?.checkoutId).toBe(checkoutId)
  })

  it('should save neither the reservation nor the payment if saving the payment fails', async () => {
    const court = await saveCourt()
    const saveFailure = new Error('Saving the payment failed')
    vi.spyOn(paymentRepository, 'save').mockRejectedValueOnce(saveFailure)

    await expect(
      useCase.execute({
        courtUuid: court.uuid,
        ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
      }),
    ).rejects.toThrow(saveFailure)

    const found = await courtRepository.findByUuid(court.uuid)
    expect(found?.activeAndPendingReservations).toEqual([])
  })

  it('should fail for a court that does not exist', async () => {
    await expect(
      useCase.execute({
        courtUuid: newUuid<CourtUuid>(),
        ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
      }),
    ).rejects.toThrow(new CourtNotFoundError())
  })

  it('should let only one of two simultaneous reservations of the same slot in', async () => {
    const court = await saveCourt()
    const reserveTheSlot = () =>
      useCase.execute({
        courtUuid: court.uuid,
        ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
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
    expect(rejected[0].reason).toEqual(new ReservationOverlapError())
    const found = await courtRepository.findByUuid(court.uuid)
    expect(found?.activeAndPendingReservations).toHaveLength(1)
  })
})
