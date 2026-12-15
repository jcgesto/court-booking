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
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { ReservationStatusNotValidForCancellationError } from '../../domain/reservation/reservation-status-not-valid-for-cancellation.error.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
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
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import {
  PaymentGateway,
  RefundCreationStatus,
} from '../ports/payment.gateway.js'
import { CancelReservationUseCase } from './cancel-reservation.use-case.js'
import { CancellationRequester } from './cancellation-requester.enum.js'

const CUSTOMER_DEADLINE_IN_HOURS = 24
// The club's local time when the cancellation is requested.
const REQUESTED_AT = Temporal.PlainDateTime.from('2027-03-15T10:00')
// More than CUSTOMER_DEADLINE_IN_HOURS after REQUESTED_AT.
const DAY_BEFORE_THE_DEADLINE = '2027-03-20'

describe('CancelReservationUseCase', () => {
  const db = useTestDatabase()
  let useCase: CancelReservationUseCase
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
  ): Promise<{
    courtUuid: CourtUuid
    reservationUuid: ReservationUuid
  }> => {
    const court = buildCourt()
      .withReservation({
        day: DAY_BEFORE_THE_DEADLINE,
        status: ReservationStatus.ACTIVE,
        ...reservation,
      })
      .build()
    await courtRepository.save(court)
    const [saved] = court.activeAndPendingReservations
    return {
      courtUuid: court.uuid,
      reservationUuid: saved.uuid,
    }
  }

  /** Saves an active reservation that can be canceled and its completed payment, unless given. */
  const saveReservationWithPayment = async (
    reservation: ReservationBuilderOptions = {},
    payment: PaymentBuilderOptions = {},
  ): Promise<{
    courtUuid: CourtUuid
    reservationUuid: ReservationUuid
    payment: Payment
  }> => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservation(reservation)
    const saved = buildPayment({
      status: PaymentStatus.COMPLETED,
      gatewayPaymentId: getGatewayPaymentId(),
      ...payment,
      reservationUuid,
    }).build()
    await paymentRepository.save(saved)
    return {
      courtUuid,
      reservationUuid,
      payment: saved,
    }
  }

  // The repository only loads active and pending reservations, so the
  // result is read from the tables.
  const findReservation = (uuid: ReservationUuid) =>
    db.query.reservation.findFirst({ where: { uuid } })

  const findPayment = (reservationUuid: ReservationUuid) =>
    paymentRepository.findByReservationUuid(reservationUuid)

  it('should request the refund of the payment from the payment gateway', async () => {
    const {
      courtUuid,
      reservationUuid,
      payment,
    } = await saveReservationWithPayment()

    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )

    expect(paymentGateway.createRefund).toHaveBeenCalledExactlyOnceWith({
      reservationUuid,
      paymentUuid: payment.uuid,
      gatewayPaymentId: payment.gatewayPaymentId,
    })
  })

  it('should read the current time in the club\'s time zone', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()

    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )

    expect(Temporal.Now.plainDateTimeISO).toHaveBeenCalledWith('Europe/Madrid')
  })

  it('should cancel the reservation and confirm the refund when the payment gateway refunds at once', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()

    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.REFUND_CONFIRMED,
      gatewayRefundId,
    })
  })

  it('should cancel the reservation and leave the refund requested when the payment gateway refunds later', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()
    paymentGateway.createRefund.mockResolvedValue({
      refundId: gatewayRefundId,
      status: RefundCreationStatus.PENDING,
    })

    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.REFUND_REQUESTED,
      gatewayRefundId,
    })
  })

  it('should keep the reservation canceled and the refund confirmed when the refund webhook records them while the payment gateway is called', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()
    paymentGateway.createRefund.mockImplementation(async () => {
      const court = await courtRepository.findByUuid(courtUuid)
      court!.cancelReservationAfterRefund(reservationUuid)
      await courtRepository.save(court!)
      const payment = await paymentRepository.findByReservationUuid(reservationUuid)
      payment!.requestRefund(gatewayRefundId)
      payment!.confirmRefund()
      await paymentRepository.save(payment!)
      return {
        refundId: gatewayRefundId,
        status: RefundCreationStatus.PENDING,
      }
    })

    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.REFUND_CONFIRMED,
      gatewayRefundId,
    })
  })

  it.each([
    [CancellationRequester.CUSTOMER, '2027-03-16', CUSTOMER_DEADLINE_IN_HOURS],
    [CancellationRequester.CLUB, '2027-03-15', 0],
  ])(
    'should throw CancellationDeadlinePassedError without requesting a refund when the deadline of the %s has passed',
    async (requestedBy, day, deadlineInHours) => {
      const {
        courtUuid,
        reservationUuid,
      } = await saveReservationWithPayment({
        day,
        start: '09:00',
        end: '10:00',
      })

      await expect(
        useCase.execute(courtUuid, reservationUuid, requestedBy),
      ).rejects.toThrow(
        new CancellationDeadlinePassedError(
          REQUESTED_AT,
          Temporal.PlainDateTime.from('2027-03-15T09:00'),
          deadlineInHours,
        ),
      )

      expect(paymentGateway.createRefund).not.toHaveBeenCalled()
      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.ACTIVE,
      })
      const payment = await findPayment(reservationUuid)
      expect(payment).toMatchObject({
        status: PaymentStatus.COMPLETED,
      })
    },
  )

  it('should let the club cancel a reservation that has not started yet, past the customer deadline', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment({
      day: '2027-03-16',
      start: '09:00',
      end: '10:00',
    })

    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CLUB,
    )

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.CANCELED,
    })
  })

  describe.each([
    CancellationRequester.CUSTOMER,
    CancellationRequester.CLUB,
  ])('when a desk reservation is canceled by %s', (requestedBy) => {
    it('should cancel the reservation without calling the payment gateway and leave the payment as it is', async () => {
      const {
        courtUuid,
        reservationUuid,
      } = await saveReservationWithPayment(
        { expiresAt: null },
        {
          channel: PaymentChannel.DESK,
          gatewayPaymentId: null,
        },
      )

      await useCase.execute(courtUuid, reservationUuid, requestedBy)

      expect(paymentGateway.createRefund).not.toHaveBeenCalled()
      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.CANCELED,
      })
      const payment = await findPayment(reservationUuid)
      expect(payment?.status).toBe(PaymentStatus.COMPLETED)
      expect(payment?.gatewayRefundId).toBeNull()
    })
  })

  it('should throw CancellationDeadlinePassedError for a desk reservation that the customer cancels past the deadline', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment(
      {
        day: '2027-03-16',
        start: '09:00',
        end: '10:00',
        expiresAt: null,
      },
      {
        channel: PaymentChannel.DESK,
        gatewayPaymentId: null,
      },
    )

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(CancellationDeadlinePassedError)

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw ReservationWithoutPaymentError for a desk reservation without a payment', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservation({ expiresAt: null })

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CLUB,
      ),
    ).rejects.toThrow(ReservationWithoutPaymentError)
  })

  it('should throw ReservationStatusNotValidForCancellationError without requesting a refund for a pending reservation', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment(
      { status: ReservationStatus.PENDING },
      {
        status: PaymentStatus.REGISTERED,
        gatewayPaymentId: null,
      },
    )

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(
      new ReservationStatusNotValidForCancellationError(
        ReservationStatus.PENDING,
      ),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.PENDING,
    })
  })

  it('should throw InvalidStatusForRefundRequestError without requesting a refund when the payment is not completed', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment(
      {},
      { status: PaymentStatus.REFUND_REQUESTED },
    )

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(
      new InvalidStatusForRefundRequestError(PaymentStatus.REFUND_REQUESTED),
    )

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw NothingChargedToRefundError without requesting a refund when nothing was charged', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment(
      {},
      { gatewayPaymentId: null },
    )

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(new NothingChargedToRefundError())

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw ReservationWithoutPaymentError without requesting a refund for a reservation without a payment', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservation()

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(new ReservationWithoutPaymentError())

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw CourtNotFoundError for a court that does not exist', async () => {
    await expect(
      useCase.execute(
        newUuid<CourtUuid>(),
        newUuid<ReservationUuid>(),
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(new CourtNotFoundError())
  })

  it('should throw ReservationNotFoundError for a reservation that does not exist', async () => {
    const { courtUuid } = await saveReservationWithPayment()

    await expect(
      useCase.execute(
        courtUuid,
        newUuid<ReservationUuid>(),
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(new ReservationNotFoundError())
  })

  it('should throw ReservationNotFoundError without requesting a refund for a reservation of another court', async () => {
    const { reservationUuid } = await saveReservationWithPayment()
    const { courtUuid: otherCourtUuid } = await saveReservationWithPayment()

    await expect(
      useCase.execute(
        otherCourtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
  })

  it('should throw ReservationNotFoundError for a reservation already canceled', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()
    await useCase.execute(
      courtUuid,
      reservationUuid,
      CancellationRequester.CUSTOMER,
    )

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(paymentGateway.createRefund).toHaveBeenCalledOnce()
  })

  it('should leave the reservation and the payment unchanged when the payment gateway fails', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()
    const gatewayFailure = new Error('Payment gateway unavailable')
    paymentGateway.createRefund.mockRejectedValue(gatewayFailure)

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(gatewayFailure)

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

  it('should cancel neither the reservation nor the payment if saving the payment fails', async () => {
    const {
      courtUuid,
      reservationUuid,
    } = await saveReservationWithPayment()
    const saveFailure = new Error('Saving the payment failed')
    vi.spyOn(paymentRepository, 'save').mockRejectedValueOnce(saveFailure)

    await expect(
      useCase.execute(
        courtUuid,
        reservationUuid,
        CancellationRequester.CUSTOMER,
      ),
    ).rejects.toThrow(saveFailure)

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    const payment = await findPayment(reservationUuid)
    expect(payment).toMatchObject({
      status: PaymentStatus.COMPLETED,
    })
  })
})
