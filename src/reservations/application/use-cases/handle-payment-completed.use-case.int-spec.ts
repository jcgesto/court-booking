import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import {
  buildPayment,
  type PaymentBuilderOptions,
} from '../../testing/builders/payment.builder.js'
import type { ReservationBuilderOptions } from '../../testing/builders/reservation.builder.js'
import { getGatewayPaymentId } from '../../testing/payment.fixtures.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import { HandlePaymentCompletedUseCase } from './handle-payment-completed.use-case.js'

describe('HandlePaymentCompletedUseCase', () => {
  const db = useTestDatabase()
  let useCase: HandlePaymentCompletedUseCase
  let courtRepository: CourtRepository
  let paymentRepository: PaymentRepository

  const testModule = useTestModule([ReservationsModule])

  beforeAll(() => {
    useCase = testModule.moduleRef.get(HandlePaymentCompletedUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
  })

  const saveReservation = async (
    reservation: ReservationBuilderOptions = {},
  ): Promise<ReservationUuid> => {
    const court = buildCourt().withReservation(reservation).build()
    await courtRepository.save(court)
    const [saved] = court.activeAndPendingReservations
    return saved.uuid
  }

  const saveReservationWithPayment = async (
    reservation: ReservationBuilderOptions = {},
    payment: PaymentBuilderOptions = {},
  ): Promise<ReservationUuid> => {
    const reservationUuid = await saveReservation(reservation)
    await paymentRepository.save(
      buildPayment({ ...payment, reservationUuid }).build(),
    )
    return reservationUuid
  }

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({ where: { uuid } })

  it('should activate a pending reservation and complete its payment with the gateway payment id', async () => {
    const reservationUuid = await saveReservationWithPayment()
    const gatewayPaymentId = getGatewayPaymentId()

    await useCase.execute(reservationUuid, gatewayPaymentId)

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    expect(
      await paymentRepository.findByReservationUuid(reservationUuid),
    ).toMatchObject({ status: PaymentStatus.COMPLETED, gatewayPaymentId })
  })

  it('should issue the access token of the reservation', async () => {
    const reservationUuid = await saveReservationWithPayment()

    await useCase.execute(reservationUuid, getGatewayPaymentId())

    expect(
      await db.query.reservationAccessToken.findFirst({
        where: { reservationUuid },
      }),
    ).toBeDefined()
  })

  it('should not issue an access token when the reservation cannot be activated', async () => {
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.EXPIRED },
      { status: PaymentStatus.EXPIRED },
    )

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(
      await db.query.reservationAccessToken.findFirst({
        where: { reservationUuid },
      }),
    ).toBeUndefined()
  })

  it('should leave an active reservation and its completed payment unchanged', async () => {
    const gatewayPaymentId = getGatewayPaymentId()
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.ACTIVE },
      { status: PaymentStatus.COMPLETED, gatewayPaymentId },
    )

    await useCase.execute(reservationUuid, getGatewayPaymentId())

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    expect(
      await paymentRepository.findByReservationUuid(reservationUuid),
    ).toMatchObject({ status: PaymentStatus.COMPLETED, gatewayPaymentId })
  })

  it('should throw ReservationNotFoundError and leave an expired reservation unchanged', async () => {
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.EXPIRED },
      { status: PaymentStatus.EXPIRED },
    )

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.EXPIRED,
    })
    expect(
      await paymentRepository.findByReservationUuid(reservationUuid),
    ).toMatchObject({ status: PaymentStatus.EXPIRED })
  })

  it('should throw ReservationWithoutPaymentError and leave a reservation without a payment unchanged', async () => {
    const reservationUuid = await saveReservation()

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationWithoutPaymentError())

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.PENDING,
    })
  })

  it('should throw CourtNotFoundError for a reservation that does not exist', async () => {
    await expect(
      useCase.execute(newUuid<ReservationUuid>(), getGatewayPaymentId()),
    ).rejects.toThrow(new CourtNotFoundError())
  })
})
