import type { TestingModule } from '@nestjs/testing'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { createTestModule } from '../../../../test/integration/test-module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { buildReservation } from '../../testing/builders/reservation.builder.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { getGatewayPaymentId } from '../../testing/payment.fixtures.js'
import { HandlePaymentCompletedUseCase } from './handle-payment-completed.use-case.js'

describe('HandlePaymentCompletedUseCase', () => {
  const db = useTestDatabase()
  let moduleRef: TestingModule
  let useCase: HandlePaymentCompletedUseCase
  let courtRepository: CourtRepository

  beforeAll(async () => {
    moduleRef = await createTestModule([ReservationsModule])
    useCase = moduleRef.get(HandlePaymentCompletedUseCase)
    courtRepository = moduleRef.get(CourtRepository)
  })

  afterAll(async () => {
    await moduleRef.close()
  })

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({
      where: { uuid },
      with: { payment: true },
    })

  it('should activate a pending reservation and complete its payment with the gateway payment id', async () => {
    const court = buildCourt().withReservation().build()
    const [reservation] = court.activeAndPendingReservations
    await courtRepository.save(court)
    const gatewayPaymentId = getGatewayPaymentId()

    await useCase.execute(reservation.uuid, gatewayPaymentId)

    expect(await findReservation(reservation.uuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
      payment: { status: PaymentStatus.COMPLETED, gatewayPaymentId },
    })
  })

  it('should leave an active reservation unchanged', async () => {
    const court = buildCourt()
      .withReservation(
        buildReservation({ status: ReservationStatus.ACTIVE }).withPayment({
          status: PaymentStatus.COMPLETED,
        }),
      )
      .build()
    const [reservation] = court.activeAndPendingReservations
    await courtRepository.save(court)

    await useCase.execute(reservation.uuid, getGatewayPaymentId())

    expect(await findReservation(reservation.uuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
      payment: { status: PaymentStatus.COMPLETED },
    })
  })

  it('should throw ReservationNotFoundError and leave an expired reservation unchanged', async () => {
    const court = buildCourt().withReservation().build()
    const [reservation] = court.activeAndPendingReservations
    court.expireReservation(reservation.uuid)
    await courtRepository.save(court)

    await expect(
      useCase.execute(reservation.uuid, getGatewayPaymentId()),
    ).rejects.toThrow(ReservationNotFoundError)

    expect(await findReservation(reservation.uuid)).toMatchObject({
      status: ReservationStatus.EXPIRED,
      payment: { status: PaymentStatus.EXPIRED },
    })
  })

  it('should throw CourtNotFoundError for a reservation that does not exist', async () => {
    await expect(
      useCase.execute(newUuid<ReservationUuid>(), getGatewayPaymentId()),
    ).rejects.toThrow(CourtNotFoundError)
  })
})
