import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import type { Payment } from '../../domain/payment/payment.entity.js'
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
import {
  getGatewayPaymentId,
  getGatewayRefundId,
} from '../../testing/payment.fixtures.js'
import { PaymentNotFoundError } from '../errors/payment-not-found.error.js'
import { RefundCreationStatus } from '../ports/payment.gateway.js'
import { HandleRefundCreatedUseCase } from './handle-refund-created.use-case.js'

describe('HandleRefundCreatedUseCase', () => {
  const db = useTestDatabase()
  let useCase: HandleRefundCreatedUseCase
  let courtRepository: CourtRepository
  let paymentRepository: PaymentRepository

  const testModule = useTestModule([ReservationsModule])

  beforeAll(() => {
    useCase = testModule.moduleRef.get(HandleRefundCreatedUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
  })

  /** Saves an active reservation and its completed payment, unless given. */
  const saveReservationWithPayment = async (
    reservation: ReservationBuilderOptions = {},
    payment: PaymentBuilderOptions = {},
  ): Promise<{
    reservationUuid: ReservationUuid
    gatewayPaymentId: string
    payment: Payment
  }> => {
    const court = buildCourt()
      .withReservation({ status: ReservationStatus.ACTIVE, ...reservation })
      .build()
    await courtRepository.save(court)
    const [{ uuid: reservationUuid }] = court.activeAndPendingReservations
    const gatewayPaymentId = getGatewayPaymentId()
    const saved = buildPayment({
      status: PaymentStatus.COMPLETED,
      ...payment,
      reservationUuid,
      gatewayPaymentId,
    }).build()
    await paymentRepository.save(saved)
    return { reservationUuid, gatewayPaymentId, payment: saved }
  }

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({ where: { uuid } })

  const findPayment = (reservationUuid: ReservationUuid) =>
    paymentRepository.findByReservationUuid(reservationUuid)

  it.each([
    [RefundCreationStatus.SUCCESS, PaymentStatus.REFUND_CONFIRMED],
    [RefundCreationStatus.PENDING, PaymentStatus.REFUND_REQUESTED],
  ])(
    'should cancel the reservation and record the refund of a payment still completed when the refund is %s',
    async (refundStatus, paymentStatus) => {
      const { reservationUuid, gatewayPaymentId } =
        await saveReservationWithPayment()
      const gatewayRefundId = getGatewayRefundId()

      await useCase.execute(gatewayPaymentId, gatewayRefundId, refundStatus)

      expect(await findReservation(reservationUuid)).toMatchObject({
        status: ReservationStatus.CANCELED,
      })
      expect(await findPayment(reservationUuid)).toMatchObject({
        status: paymentStatus,
        gatewayRefundId,
      })
    },
  )

  it('should cancel a reservation whose cancellation deadline has passed', async () => {
    const { reservationUuid, gatewayPaymentId } =
      await saveReservationWithPayment({ day: '2020-03-10' })

    await useCase.execute(
      gatewayPaymentId,
      getGatewayRefundId(),
      RefundCreationStatus.SUCCESS,
    )

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
  })

  it('should leave the reservation and the payment unchanged when the payment already has its refund', async () => {
    const gatewayRefundId = getGatewayRefundId()
    const { reservationUuid, gatewayPaymentId } =
      await saveReservationWithPayment(
        { status: ReservationStatus.CANCELED },
        { status: PaymentStatus.REFUND_REQUESTED, gatewayRefundId },
      )

    await useCase.execute(
      gatewayPaymentId,
      gatewayRefundId,
      RefundCreationStatus.SUCCESS,
    )

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.REFUND_REQUESTED,
      gatewayRefundId,
    })
  })

  it('should leave the reservation and the payment unchanged when the cancellation records the refund while it waits for the lock', async () => {
    const gatewayRefundId = getGatewayRefundId()
    const { reservationUuid, gatewayPaymentId, payment } =
      await saveReservationWithPayment(
        { status: ReservationStatus.CANCELED },
        { status: PaymentStatus.REFUND_CONFIRMED, gatewayRefundId },
      )
    vi.spyOn(paymentRepository, 'findByGatewayPaymentId').mockResolvedValueOnce(
      buildPayment({
        uuid: payment.uuid,
        reservationUuid,
        amount: payment.amount,
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId,
      }).build(),
    )

    await useCase.execute(
      gatewayPaymentId,
      gatewayRefundId,
      RefundCreationStatus.SUCCESS,
    )

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.REFUND_CONFIRMED,
      gatewayRefundId,
    })
  })

  it('should throw PaymentNotFoundError for a payment intent that matches no payment', async () => {
    await expect(
      useCase.execute(
        getGatewayPaymentId(),
        getGatewayRefundId(),
        RefundCreationStatus.SUCCESS,
      ),
    ).rejects.toThrow(new PaymentNotFoundError())
  })

  it('should cancel neither the reservation nor the payment if saving the payment fails', async () => {
    const { reservationUuid, gatewayPaymentId } =
      await saveReservationWithPayment()
    const saveFailure = new Error('Saving the payment failed')
    vi.spyOn(paymentRepository, 'save').mockRejectedValueOnce(saveFailure)

    await expect(
      useCase.execute(
        gatewayPaymentId,
        getGatewayRefundId(),
        RefundCreationStatus.SUCCESS,
      ),
    ).rejects.toThrow(saveFailure)

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.COMPLETED,
      gatewayRefundId: null,
    })
  })
})
