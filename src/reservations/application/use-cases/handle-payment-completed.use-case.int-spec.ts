import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { createMock } from '@golevelup/ts-vitest'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { CustomerNotificationGateway } from '../ports/customer-notification.gateway.js'
import { ReservationAccessTokenStore } from '../ports/reservation-access-token.store.js'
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
  let reservationAccessTokenStore: ReservationAccessTokenStore

  const customerNotificationGateway = createMock<CustomerNotificationGateway>()

  const testModule = useTestModule(
    [ReservationsModule],
    [
      {
        provide: CustomerNotificationGateway,
        useValue: customerNotificationGateway,
      },
    ],
  )

  beforeAll(() => {
    useCase = testModule.moduleRef.get(HandlePaymentCompletedUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
    reservationAccessTokenStore = testModule.moduleRef.get(
      ReservationAccessTokenStore,
    )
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
      buildPayment({
        ...payment,
        reservationUuid,
      }).build(),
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

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    const storedPayment = await paymentRepository.findByReservationUuid(reservationUuid)
    expect(storedPayment).toMatchObject({
      status: PaymentStatus.COMPLETED,
      gatewayPaymentId,
    })
  })

  it('should issue the access token of the reservation', async () => {
    const reservationUuid = await saveReservationWithPayment()
    const issue = vi.spyOn(reservationAccessTokenStore, 'issue')

    await useCase.execute(reservationUuid, getGatewayPaymentId())

    expect(issue).toHaveBeenCalledExactlyOnceWith(reservationUuid)
  })

  it('should throw ReservationNotFoundError without issuing an access token for an expired reservation', async () => {
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.EXPIRED },
      { status: PaymentStatus.EXPIRED },
    )
    const issue = vi.spyOn(reservationAccessTokenStore, 'issue')

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(issue).not.toHaveBeenCalled()
  })

  describe('when the reservation is activated', () => {
    it('should send the reservation confirmation to the customer with a valid access token', async () => {
      const court = buildCourt().withReservation().build()
      const [reservation] = court.activeAndPendingReservations
      await courtRepository.save(court)
      const payment = buildPayment({
        reservationUuid: reservation.uuid,
      }).build()
      await paymentRepository.save(payment)

      await useCase.execute(reservation.uuid, getGatewayPaymentId())

      expect(
        customerNotificationGateway.sendReservationConfirmed,
      ).toHaveBeenCalledOnce()
      const [message] = customerNotificationGateway.sendReservationConfirmed.mock.calls[0]
      expect(message).toMatchObject({
        customerName: reservation.customer.fullName,
        customerEmail: reservation.customer.email.value,
        courtUuid: court.uuid,
        courtName: court.name,
        reservationUuid: reservation.uuid,
        amountInCents: payment.amount,
        paymentChannel: PaymentChannel.ONLINE,
        cancellationDeadlineInHours: 24,
      })
      expect(message.start.toString()).toBe(
        reservation.startTime.value.toString(),
      )
      expect(message.end.toString()).toBe(reservation.endTime.value.toString())
      const isValid = await reservationAccessTokenStore.verify(
        reservation.uuid,
        message.accessToken,
      )
      expect(isValid).toBe(true)
    })

    it('should keep the reservation active when the confirmation email cannot be sent', async () => {
      const reservationUuid = await saveReservationWithPayment()
      customerNotificationGateway.sendReservationConfirmed.mockRejectedValueOnce(
        new Error('Sending the email failed'),
      )

      await useCase.execute(reservationUuid, getGatewayPaymentId())

      const reservation = await findReservation(reservationUuid)
      expect(reservation).toMatchObject({
        status: ReservationStatus.ACTIVE,
      })
    })
  })

  it('should neither send an email nor issue a token for a reservation that already was active', async () => {
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.ACTIVE },
      {
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId: getGatewayPaymentId(),
      },
    )
    const issue = vi.spyOn(reservationAccessTokenStore, 'issue')

    await useCase.execute(reservationUuid, getGatewayPaymentId())

    expect(
      customerNotificationGateway.sendReservationConfirmed,
    ).not.toHaveBeenCalled()
    expect(issue).not.toHaveBeenCalled()
  })

  it('should throw ReservationNotFoundError without sending an email for an expired reservation', async () => {
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.EXPIRED },
      { status: PaymentStatus.EXPIRED },
    )

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationNotFoundError())

    expect(
      customerNotificationGateway.sendReservationConfirmed,
    ).not.toHaveBeenCalled()
  })

  it('should leave an active reservation and its completed payment unchanged', async () => {
    const gatewayPaymentId = getGatewayPaymentId()
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.ACTIVE },
      {
        status: PaymentStatus.COMPLETED,
        gatewayPaymentId,
      },
    )

    await useCase.execute(reservationUuid, getGatewayPaymentId())

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.ACTIVE,
    })
    const storedPayment = await paymentRepository.findByReservationUuid(reservationUuid)
    expect(storedPayment).toMatchObject({
      status: PaymentStatus.COMPLETED,
      gatewayPaymentId,
    })
  })

  it('should throw ReservationNotFoundError and leave an expired reservation unchanged', async () => {
    const reservationUuid = await saveReservationWithPayment(
      { status: ReservationStatus.EXPIRED },
      { status: PaymentStatus.EXPIRED },
    )

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationNotFoundError())

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.EXPIRED,
    })
    const storedPayment = await paymentRepository.findByReservationUuid(reservationUuid)
    expect(storedPayment).toMatchObject({ status: PaymentStatus.EXPIRED })
  })

  it('should throw ReservationWithoutPaymentError and leave a reservation without a payment unchanged', async () => {
    const reservationUuid = await saveReservation()

    await expect(
      useCase.execute(reservationUuid, getGatewayPaymentId()),
    ).rejects.toThrow(new ReservationWithoutPaymentError())

    const reservation = await findReservation(reservationUuid)
    expect(reservation).toMatchObject({
      status: ReservationStatus.PENDING,
    })
  })

  it('should throw CourtNotFoundError for a reservation that does not exist', async () => {
    await expect(
      useCase.execute(newUuid<ReservationUuid>(), getGatewayPaymentId()),
    ).rejects.toThrow(new CourtNotFoundError())
  })
})
