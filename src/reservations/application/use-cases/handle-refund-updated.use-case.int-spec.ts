import { createMock } from '@golevelup/ts-vitest'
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
import { GatewayRefundStatus } from '../ports/gateway-refund-status.enum.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { HandleRefundUpdatedUseCase } from './handle-refund-updated.use-case.js'

describe('HandleRefundUpdatedUseCase', () => {
  const db = useTestDatabase()
  let useCase: HandleRefundUpdatedUseCase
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
    useCase = testModule.moduleRef.get(HandleRefundUpdatedUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
  })

  const mockGatewayRefund = (
    refundId: string,
    status: GatewayRefundStatus | null,
  ) => paymentGateway.getRefund.mockResolvedValue({
    refundId,
    status,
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
      .withReservation({
        status: ReservationStatus.ACTIVE,
        ...reservation,
      })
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
    return {
      reservationUuid,
      gatewayPaymentId,
      payment: saved,
    }
  }

  /** Saves a canceled reservation and its payment with the given refund. */
  const saveRefundedReservation = (
    gatewayRefundId: string,
    status: PaymentStatus,
  ) =>
    saveReservationWithPayment(
      { status: ReservationStatus.CANCELED },
      {
        status,
        gatewayRefundId,
      },
    )

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({ where: { uuid } })

  const findPayment = (reservationUuid: ReservationUuid) =>
    paymentRepository.findByReservationUuid(reservationUuid)

  describe('when the payment has no refund yet', () => {
    it.each([
      [GatewayRefundStatus.PENDING, PaymentStatus.REFUND_REQUESTED],
      [GatewayRefundStatus.SUCCEEDED, PaymentStatus.REFUND_CONFIRMED],
      [GatewayRefundStatus.FAILED, PaymentStatus.REFUND_FAILED],
    ])(
      'should cancel the reservation and record in the payment the refund with status %s in the payment gateway',
      async (gatewayStatus, paymentStatus) => {
        const {
          reservationUuid,
          gatewayPaymentId,
        } = await saveReservationWithPayment()
        const refundId = getGatewayRefundId()
        mockGatewayRefund(refundId, gatewayStatus)

        await useCase.execute(gatewayPaymentId, refundId)

        expect(paymentGateway.getRefund).toHaveBeenCalledExactlyOnceWith(
          refundId,
        )
        const reservation = await findReservation(reservationUuid)
        expect(reservation).toMatchObject({
          status: ReservationStatus.CANCELED,
        })
        const payment = await findPayment(reservationUuid)
        expect(payment).toMatchObject({
          status: paymentStatus,
          gatewayRefundId: refundId,
        })
      },
    )

    it('should cancel a reservation whose cancellation deadline has passed', async () => {
      const {
        reservationUuid,
        gatewayPaymentId,
      } = await saveReservationWithPayment({ day: '2020-03-10' })
      const refundId = getGatewayRefundId()
      mockGatewayRefund(refundId, GatewayRefundStatus.SUCCEEDED)

      await useCase.execute(gatewayPaymentId, refundId)

      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.CANCELED,
      })
    })

    it('should cancel neither the reservation nor the payment if saving the payment fails', async () => {
      const {
        reservationUuid,
        gatewayPaymentId,
      } = await saveReservationWithPayment()
      const refundId = getGatewayRefundId()
      mockGatewayRefund(refundId, GatewayRefundStatus.SUCCEEDED)
      const saveFailure = new Error('Saving the payment failed')
      vi.spyOn(paymentRepository, 'save').mockRejectedValueOnce(saveFailure)

      await expect(useCase.execute(gatewayPaymentId, refundId)).rejects.toThrow(
        saveFailure,
      )

      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.ACTIVE,
      })
      const payment = await findPayment(reservationUuid)
      expect(payment).toMatchObject({
        status: PaymentStatus.COMPLETED,
        gatewayRefundId: null,
      })
    })
  })

  describe('when the payment already has the refund', () => {
    it.each([
      [
        PaymentStatus.REFUND_REQUESTED,
        GatewayRefundStatus.PENDING,
        PaymentStatus.REFUND_REQUESTED,
      ],
      [
        PaymentStatus.REFUND_REQUESTED,
        GatewayRefundStatus.SUCCEEDED,
        PaymentStatus.REFUND_CONFIRMED,
      ],
      [
        PaymentStatus.REFUND_REQUESTED,
        GatewayRefundStatus.FAILED,
        PaymentStatus.REFUND_FAILED,
      ],
      [
        PaymentStatus.REFUND_CONFIRMED,
        GatewayRefundStatus.FAILED,
        PaymentStatus.REFUND_FAILED,
      ],
      [
        PaymentStatus.REFUND_FAILED,
        GatewayRefundStatus.SUCCEEDED,
        PaymentStatus.REFUND_FAILED,
      ],
    ])(
      'should take a payment in status %s with the refund %s in the payment gateway to %s',
      async (currentStatus, gatewayStatus, expectedStatus) => {
        const refundId = getGatewayRefundId()
        const {
          reservationUuid,
          gatewayPaymentId,
        } = await saveRefundedReservation(refundId, currentStatus)
        mockGatewayRefund(refundId, gatewayStatus)

        await useCase.execute(gatewayPaymentId, refundId)

        const reservation = await findReservation(reservationUuid)
        expect(reservation).toMatchObject({
          status: ReservationStatus.CANCELED,
        })
        const payment = await findPayment(reservationUuid)
        expect(payment).toMatchObject({
          status: expectedStatus,
          gatewayRefundId: refundId,
        })
      },
    )

    it('should confirm the refund of a payment that the cancellation moved to refund requested while the use case waited for the lock', async () => {
      const refundId = getGatewayRefundId()
      const {
        reservationUuid,
        gatewayPaymentId,
        payment,
      } = await saveRefundedReservation(refundId, PaymentStatus.REFUND_REQUESTED)
      vi.spyOn(
        paymentRepository,
        'findByGatewayPaymentId',
      ).mockResolvedValueOnce(
        buildPayment({
          uuid: payment.uuid,
          reservationUuid,
          amount: payment.amount,
          status: PaymentStatus.COMPLETED,
          gatewayPaymentId,
        }).build(),
      )
      mockGatewayRefund(refundId, GatewayRefundStatus.SUCCEEDED)

      await useCase.execute(gatewayPaymentId, refundId)

      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.CANCELED,
      })
      const storedPayment = await findPayment(reservationUuid)
      expect(storedPayment).toMatchObject({
        status: PaymentStatus.REFUND_CONFIRMED,
        gatewayRefundId: refundId,
      })
    })
  })

  it('should leave the payment unchanged, without asking the payment gateway, for a refund other than the one the payment has', async () => {
    const paymentRefundId = getGatewayRefundId()
    const {
      reservationUuid,
      gatewayPaymentId,
    } = await saveRefundedReservation(
      paymentRefundId,
      PaymentStatus.REFUND_CONFIRMED,
    )

    await useCase.execute(gatewayPaymentId, getGatewayRefundId())

    expect(paymentGateway.getRefund).not.toHaveBeenCalled()
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.REFUND_CONFIRMED,
      gatewayRefundId: paymentRefundId,
    })
  })

  it('should leave the reservation and the payment unchanged for a refund status the platform does not handle', async () => {
    const {
      reservationUuid,
      gatewayPaymentId,
    } = await saveReservationWithPayment()
    const refundId = getGatewayRefundId()
    mockGatewayRefund(refundId, null)

    await useCase.execute(gatewayPaymentId, refundId)

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.COMPLETED,
      gatewayRefundId: null,
    })
  })

  it('should throw PaymentNotFoundError for a payment intent that matches no payment', async () => {
    await expect(
      useCase.execute(getGatewayPaymentId(), getGatewayRefundId()),
    ).rejects.toThrow(new PaymentNotFoundError())

    expect(paymentGateway.getRefund).not.toHaveBeenCalled()
  })
})
