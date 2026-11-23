import { faker } from '@faker-js/faker'
import { createMock } from '@golevelup/ts-vitest'
import type { TestingModule } from '@nestjs/testing'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { createTestModule } from '../../../../test/integration/test-module.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { CheckoutExpirationResult } from '../ports/checkout-expiration-result.enum.js'
import { PaymentGatewayPort } from '../ports/payment-gateway.port.js'
import { ReservationExpirationUseCase } from './reservation-expiration.use-case.js'

describe('ReservationExpirationUseCase', () => {
  const db = useTestDatabase()
  let moduleRef: TestingModule
  let useCase: ReservationExpirationUseCase
  let courtRepository: CourtRepository

  const paymentGateway = createMock<PaymentGatewayPort>()

  beforeAll(async () => {
    moduleRef = await createTestModule(
      [ReservationsModule],
      [{ provide: PaymentGatewayPort, useValue: paymentGateway }],
    )
    useCase = moduleRef.get(ReservationExpirationUseCase)
    courtRepository = moduleRef.get(CourtRepository)
  })

  beforeEach(() => {
    vi.clearAllMocks()
    paymentGateway.expireCheckout.mockResolvedValue(
      CheckoutExpirationResult.EXPIRATION_COMPLETED,
    )
  })

  afterAll(async () => {
    await moduleRef.close()
  })

  /** Saves a court with one pending reservation whose hold has already ended. */
  const saveExpiredReservation = async (checkoutId: string | null) => {
    const court = buildCourt()
      .withReservation(
        buildReservation({ expiresAt: faker.date.recent() }).withPayment({
          checkoutId,
        }),
      )
      .build()
    await courtRepository.save(court)
    const [reservation] = court.activeAndPendingReservations
    return reservation.uuid
  }

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({
      where: { uuid },
      with: { payment: true },
    })

  it.each([
    CheckoutExpirationResult.EXPIRATION_COMPLETED,
    CheckoutExpirationResult.ALREADY_EXPIRED,
  ])(
    'should expire the reservation and its payment when the checkout is %s',
    async (result) => {
      const checkoutId = getCheckoutId()
      const reservationUuid = await saveExpiredReservation(checkoutId)
      paymentGateway.expireCheckout.mockResolvedValue(result)

      await useCase.execute()

      expect(paymentGateway.expireCheckout).toHaveBeenCalledExactlyOnceWith(
        checkoutId,
      )
      expect(await findReservation(reservationUuid)).toMatchObject({
        status: ReservationStatus.EXPIRED,
        payment: { status: PaymentStatus.EXPIRED },
      })
    },
  )

  it('should leave the reservation pending when the customer already paid', async () => {
    const reservationUuid = await saveExpiredReservation(getCheckoutId())
    paymentGateway.expireCheckout.mockResolvedValue(
      CheckoutExpirationResult.ALREADY_PAID,
    )

    await useCase.execute()

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.PENDING,
      payment: { status: PaymentStatus.REGISTERED },
    })
  })

  it('should expire a reservation without a checkout session without calling the payment gateway', async () => {
    const reservationUuid = await saveExpiredReservation(null)

    await useCase.execute()

    expect(paymentGateway.expireCheckout).not.toHaveBeenCalled()
    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.EXPIRED,
      payment: { status: PaymentStatus.EXPIRED },
    })
  })

  it('should go on with the other reservations when one fails', async () => {
    const failingCheckoutId = getCheckoutId()
    const failing = await saveExpiredReservation(failingCheckoutId)
    const other = await saveExpiredReservation(getCheckoutId())
    paymentGateway.expireCheckout.mockImplementation(async (checkoutId) => {
      if (checkoutId === failingCheckoutId) {
        throw new Error('Payment gateway unavailable')
      }
      return CheckoutExpirationResult.EXPIRATION_COMPLETED
    })

    await useCase.execute()

    expect(await findReservation(failing)).toMatchObject({
      status: ReservationStatus.PENDING,
    })
    expect(await findReservation(other)).toMatchObject({
      status: ReservationStatus.EXPIRED,
    })
  })
})
