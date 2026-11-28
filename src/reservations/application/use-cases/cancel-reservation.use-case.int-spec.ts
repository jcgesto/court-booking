import { createMock } from '@golevelup/ts-vitest'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { InvalidStatusForRefundRequestError } from '../../domain/payment/invalid-status-for-refund-request.error.js'
import { NothingChargedToRefundError } from '../../domain/payment/nothing-charged-to-refund.error.js'
import type { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { CancellationDeadlinePassedError } from '../../domain/reservation/cancellation-deadline-passed.error.js'
import { CANCELLATION_DEADLINE_IN_HOURS } from '../../domain/reservation/reservation.entity.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatusNotValidForCancellationError } from '../../domain/reservation/reservation-status-not-valid-for-cancellation.error.js'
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
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import {
  PaymentGateway,
  RefundCreationStatus,
} from '../ports/payment.gateway.js'
import { CancelReservationUseCase } from './cancel-reservation.use-case.js'

// The club's local time when the cancellation is requested.
const REQUESTED_AT = Temporal.PlainDateTime.from('2027-03-15T10:00')
// More than CANCELLATION_DEADLINE_IN_HOURS after REQUESTED_AT.
const DAY_BEFORE_THE_DEADLINE = '2027-03-20'

describe('CancelReservationUseCase', () => {
  const db = useTestDatabase()
  let useCase: CancelReservationUseCase
  let courtRepository: CourtRepository
  let paymentRepository: PaymentRepository

  const paymentGateway = createMock<PaymentGateway>()

  const testModule = useTestModule(
    [ReservationsModule],
    [{ provide: PaymentGateway, useValue: paymentGateway }],
  )

  beforeAll(() => {
    useCase = testModule.moduleRef.get(CancelReservationUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
  })

  let gatewayRefundId: string

  beforeEach(() => {
    vi.spyOn(Temporal.Now, 'plainDateTimeISO').mockReturnValue(REQUESTED_AT)
    gatewayRefundId = getGatewayRefundId()
    paymentGateway.createRefund.mockResolvedValue({
      refundId: gatewayRefundId,
      status: RefundCreationStatus.SUCCESS,
    })
  })

  const saveReservation = async (
    reservation: ReservationBuilderOptions = {},
  ): Promise<ReservationUuid> => {
    const court = buildCourt()
      .withReservation({
        day: DAY_BEFORE_THE_DEADLINE,
        status: ReservationStatus.ACTIVE,
        ...reservation,
      })
      .build()
    await courtRepository.save(court)
    const [saved] = court.activeAndPendingReservations
    return saved.uuid
  }

  /** Saves an active reservation that can be canceled and its completed payment, unless given. */
  const saveReservationWithPayment = async (
    reservation: ReservationBuilderOptions = {},
    payment: PaymentBuilderOptions = {},
  ): Promise<{ reservationUuid: ReservationUuid; payment: Payment }> => {
    const reservationUuid = await saveReservation(reservation)
    const saved = buildPayment({
      status: PaymentStatus.COMPLETED,
      gatewayPaymentId: getGatewayPaymentId(),
      ...payment,
      reservationUuid,
    }).build()
    await paymentRepository.save(saved)
    return { reservationUuid, payment: saved }
  }

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({ where: { uuid } })

  const findPayment = (reservationUuid: ReservationUuid) =>
    paymentRepository.findByReservationUuid(reservationUuid)

  it('should request the refund of the payment from the payment gateway', async () => {
    const { reservationUuid, payment } = await saveReservationWithPayment()

    await useCase.execute(reservationUuid)

    expect(paymentGateway.createRefund).toHaveBeenCalledExactlyOnceWith({
      reservationUuid,
      paymentUuid: payment.uuid,
      gatewayPaymentId: payment.gatewayPaymentId,
    })
  })

  it('should read the current time in the local time zone', async () => {
    const { reservationUuid } = await saveReservationWithPayment()

    await useCase.execute(reservationUuid)

    expect(Temporal.Now.plainDateTimeISO).toHaveBeenCalledWith('Europe/Madrid')
  })

  it('should cancel the reservation and confirm the refund when the payment gateway refunds at once', async () => {
    const { reservationUuid } = await saveReservationWithPayment()

    await useCase.execute(reservationUuid)

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.REFUND_CONFIRMED,
      gatewayRefundId,
    })
  })

  it('should cancel the reservation and leave the refund requested when the payment gateway refunds later', async () => {
    const { reservationUuid } = await saveReservationWithPayment()
    paymentGateway.createRefund.mockResolvedValue({
      refundId: gatewayRefundId,
      status: RefundCreationStatus.PENDING,
    })

    await useCase.execute(reservationUuid)

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.REFUND_REQUESTED,
      gatewayRefundId,
    })
  })

  it('should throw CancellationDeadlinePassedError without requesting a refund when the deadline has passed', async () => {
    const { reservationUuid } = await saveReservationWithPayment({
      day: '2027-03-16',
      start: '09:00',
      end: '10:00',
    })

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      new CancellationDeadlinePassedError(
        REQUESTED_AT,
        Temporal.PlainDateTime.from('2027-03-15T09:00'),
        CANCELLATION_DEADLINE_IN_HOURS,
      ),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.COMPLETED,
    })
  })

  it('should throw ReservationStatusNotValidForCancellationError without requesting a refund for a pending reservation', async () => {
    const { reservationUuid } = await saveReservationWithPayment(
      { status: ReservationStatus.PENDING },
      { status: PaymentStatus.REGISTERED, gatewayPaymentId: null },
    )

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      new ReservationStatusNotValidForCancellationError(
        ReservationStatus.PENDING,
      ),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.PENDING,
    })
  })

  it('should throw InvalidStatusForRefundRequestError without requesting a refund when the payment is not completed', async () => {
    const { reservationUuid } = await saveReservationWithPayment(
      {},
      { status: PaymentStatus.REFUND_REQUESTED },
    )

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      new InvalidStatusForRefundRequestError(PaymentStatus.REFUND_REQUESTED),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw NothingChargedToRefundError without requesting a refund when nothing was charged', async () => {
    const { reservationUuid } = await saveReservationWithPayment(
      {},
      { gatewayPaymentId: null },
    )

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      new NothingChargedToRefundError(),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw ReservationWithoutPaymentError without requesting a refund for a reservation without a payment', async () => {
    const reservationUuid = await saveReservation()

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      new ReservationWithoutPaymentError(),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw ReservationNotFoundError for a reservation that does not exist', async () => {
    await expect(useCase.execute(newUuid<ReservationUuid>())).rejects.toThrow(
      new ReservationNotFoundError(),
    )
  })

  it('should throw ReservationNotFoundError for a reservation already canceled', async () => {
    const { reservationUuid } = await saveReservationWithPayment()
    await useCase.execute(reservationUuid)

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      new ReservationNotFoundError(),
    )

    expect(paymentGateway.createRefund).toHaveBeenCalledOnce()
  })

  it('should leave the reservation and the payment unchanged when the payment gateway fails', async () => {
    const { reservationUuid } = await saveReservationWithPayment()
    const gatewayFailure = new Error('Payment gateway unavailable')
    paymentGateway.createRefund.mockRejectedValue(gatewayFailure)

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(
      gatewayFailure,
    )

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.COMPLETED,
      gatewayRefundId: null,
    })
  })

  it('should cancel neither the reservation nor the payment if saving the payment fails', async () => {
    const { reservationUuid } = await saveReservationWithPayment()
    const saveFailure = new Error('Saving the payment failed')
    vi.spyOn(paymentRepository, 'save').mockRejectedValueOnce(saveFailure)

    await expect(useCase.execute(reservationUuid)).rejects.toThrow(saveFailure)

    expect(await findReservation(reservationUuid)).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    expect(await findPayment(reservationUuid)).toMatchObject({
      status: PaymentStatus.COMPLETED,
    })
  })
})
