import { faker } from '@faker-js/faker'
import { createMock } from '@golevelup/ts-vitest'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildPayment } from '../../testing/builders/payment.builder.js'
import { getCheckoutId } from '../../testing/payment.fixtures.js'
import { CheckoutExpirationResult } from '../ports/checkout-expiration-result.enum.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { ReservationExpirationUseCase } from './reservation-expiration.use-case.js'

describe('ReservationExpirationUseCase', () => {
  const db = useTestDatabase()
  let useCase: ReservationExpirationUseCase
  let courtRepository: CourtRepository
  let paymentRepository: PaymentRepository

  const paymentGateway = createMock<PaymentGateway>()

  const testModule = useTestModule(
    [ReservationsModule],
    [{
      provide: PaymentGateway,
      useValue: paymentGateway,
    }],
  )

  beforeAll(() => {
    useCase = testModule.moduleRef.get(ReservationExpirationUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
  })

  beforeEach(() => {
    paymentGateway.expireCheckout.mockResolvedValue(
      CheckoutExpirationResult.EXPIRATION_COMPLETED,
    )
  })

  /** Saves a court with one pending reservation whose hold has already ended, and its payment. */
  const saveExpiredReservation = async (
    checkoutId: string | null,
  ): Promise<ReservationUuid> => {
    const court = buildCourt()
      .withReservation({ expiresAt: faker.date.recent() })
      .build()
    await courtRepository.save(court)
    const [reservation] = court.activeAndPendingReservations
    await paymentRepository.save(
      buildPayment({
        reservationUuid: reservation.uuid,
        checkoutId,
      }).build(),
    )
    return reservation.uuid
  }

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({ where: { uuid } })

  const findPayment = (reservationUuid: ReservationUuid) =>
    paymentRepository.findByReservationUuid(reservationUuid)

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
      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.EXPIRED,
      })
      const payment = await findPayment(reservationUuid)
      expect(payment).toMatchObject({
        status: PaymentStatus.EXPIRED,
      })
    },
  )

  it('should leave the reservation pending and its payment registered when the customer already paid', async () => {
    const reservationUuid = await saveExpiredReservation(getCheckoutId())
    paymentGateway.expireCheckout.mockResolvedValue(
      CheckoutExpirationResult.ALREADY_PAID,
    )

    await useCase.execute()

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.PENDING,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.REGISTERED,
    })
  })

  it('should expire a reservation without a checkout session and its payment without calling the payment gateway', async () => {
    const reservationUuid = await saveExpiredReservation(null)

    await useCase.execute()

    expect(paymentGateway.expireCheckout).not.toHaveBeenCalled()
    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.EXPIRED,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.EXPIRED,
    })
  })

  it('should expire the other reservations and leave pending the one whose checkout the payment gateway fails to expire', async () => {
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

    const failingReservation = await findReservation(failing)
    expect(failingReservation).toMatchObject({
      status: ReservationStatus.PENDING,
    })
    const failingPayment = await findPayment(failing)
    expect(failingPayment).toMatchObject({
      status: PaymentStatus.REGISTERED,
    })
    const otherReservation = await findReservation(other)
    expect(otherReservation).toMatchObject({
      status: ReservationStatus.EXPIRED,
    })
    const otherPayment = await findPayment(other)
    expect(otherPayment).toMatchObject({
      status: PaymentStatus.EXPIRED,
    })
  })

  it('should expire neither the reservation nor the payment if saving the payment fails', async () => {
    const reservationUuid = await saveExpiredReservation(getCheckoutId())
    vi.spyOn(paymentRepository, 'save').mockRejectedValueOnce(
      new Error('Saving the payment failed'),
    )

    await useCase.execute()

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.PENDING,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.REGISTERED,
    })
  })
})
