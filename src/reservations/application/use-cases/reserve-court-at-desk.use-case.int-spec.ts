import { createMock } from '@golevelup/ts-vitest'
import { useTestDatabase } from '../../../../test/integration/test-database.js'
import { useTestModule } from '../../../../test/integration/test-module.js'
import { newUuid } from '../../../shared/domain/uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { ReservationOverlapError } from '../../domain/court/reservation-overlap.error.js'
import { NegativeAmountError } from '../../domain/payment/negative-amount.error.js'
import { PaymentStatus } from '../../domain/payment/payment-status.enum.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import type { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'
import { ReservationStatus } from '../../domain/shared/reservation-status.enum.js'
import { ReservationsModule } from '../../reservations.module.js'
import { buildCourt } from '../../testing/builders/court.builder.js'
import { getReserveCourtBody } from '../../testing/court-request.fixtures.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { CustomerNotificationGateway } from '../ports/customer-notification.gateway.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { ReservationAccessTokenStore } from '../ports/reservation-access-token.store.js'
import { ReserveCourtAtDeskUseCase } from './reserve-court-at-desk.use-case.js'

// The built court is open every day, so any day works.
const DAY = '2026-11-16'

describe('ReserveCourtAtDeskUseCase', () => {
  const db = useTestDatabase()
  let useCase: ReserveCourtAtDeskUseCase
  let courtRepository: CourtRepository
  let paymentRepository: PaymentRepository
  let reservationAccessTokenStore: ReservationAccessTokenStore

  const paymentGateway = createMock<PaymentGateway>()
  const customerNotificationGateway = createMock<CustomerNotificationGateway>()

  const testModule = useTestModule(
    [ReservationsModule],
    [
      {
        provide: PaymentGateway,
        useValue: paymentGateway,
      },
      {
        provide: CustomerNotificationGateway,
        useValue: customerNotificationGateway,
      },
    ],
  )

  beforeAll(() => {
    useCase = testModule.moduleRef.get(ReserveCourtAtDeskUseCase)
    courtRepository = testModule.moduleRef.get(CourtRepository)
    paymentRepository = testModule.moduleRef.get(PaymentRepository)
    reservationAccessTokenStore = testModule.moduleRef.get(
      ReservationAccessTokenStore,
    )
  })

  const saveCourt = async () => {
    const court = buildCourt().build()
    await courtRepository.save(court)
    return court
  }

  // The repository only loads active and pending reservations, so a
  // reservation that was not stored is read from the table.
  const countReservations = async () =>
    (await db.query.reservation.findMany()).length

  it('should save an active reservation without an expiration', async () => {
    const court = await saveCourt()

    const reservationUuid = await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
    })

    const found = await courtRepository.findByUuid(court.uuid)
    const [reservation] = found?.activeAndPendingReservations ?? []
    expect(reservation.uuid).toBe(reservationUuid)
    expect(reservation.status).toBe(ReservationStatus.ACTIVE)
    expect(reservation.expiresAt).toBeNull()
  })

  it('should save a completed desk payment with the amount given and no gateway ids', async () => {
    const court = await saveCourt()

    const reservationUuid = await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
      amountInCents: 1234,
    })

    const payment = await paymentRepository.findByReservationUuid(
      reservationUuid as ReservationUuid,
    )
    expect(payment).toMatchObject({
      amount: 1234,
      channel: PaymentChannel.DESK,
      status: PaymentStatus.COMPLETED,
      checkoutId: null,
      gatewayPaymentId: null,
      gatewayRefundId: null,
    })
  })

  it('should charge the price of the court, its slots by the cost per slot, when no amount is given', async () => {
    const court = await saveCourt()

    const reservationUuid = await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({
        startTime: `${DAY}T10:00`,
        endTime: `${DAY}T11:30`,
      }),
    })

    const payment = await paymentRepository.findByReservationUuid(
      reservationUuid as ReservationUuid,
    )
    expect(payment?.amount).toBe(3 * court.costPerSlot)
  })

  it('should save a free payment when the amount is 0', async () => {
    const court = await saveCourt()

    const reservationUuid = await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
      amountInCents: 0,
    })

    const payment = await paymentRepository.findByReservationUuid(
      reservationUuid as ReservationUuid,
    )
    expect(payment?.amount).toBe(0)
  })

  it('should throw NegativeAmountError and save nothing when the amount is negative', async () => {
    const court = await saveCourt()

    await expect(
      useCase.execute({
        courtUuid: court.uuid,
        ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
        amountInCents: -1,
      }),
    ).rejects.toThrow(NegativeAmountError)

    const reservationCount = await countReservations()
    expect(reservationCount).toBe(0)
    expect(customerNotificationGateway.sendReservationConfirmed).not.toHaveBeenCalled()
  })

  it('should throw ReservationOverlapError for a slot that is already reserved', async () => {
    const court = await saveCourt()
    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({
        startTime: `${DAY}T10:00`,
        endTime: `${DAY}T11:00`,
      }),
    })

    await expect(
      useCase.execute({
        courtUuid: court.uuid,
        ...getReserveCourtBody({
          startTime: `${DAY}T10:30`,
          endTime: `${DAY}T11:30`,
        }),
      }),
    ).rejects.toThrow(ReservationOverlapError)

    const reservationCount = await countReservations()
    expect(reservationCount).toBe(1)
  })

  it('should throw CourtNotFoundError for a court that does not exist', async () => {
    await expect(
      useCase.execute({
        courtUuid: newUuid<CourtUuid>(),
        ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
      }),
    ).rejects.toThrow(new CourtNotFoundError())
  })

  it('should issue an access token and send the confirmation of a desk payment', async () => {
    const court = await saveCourt()
    const body = getReserveCourtBody({ startTime: `${DAY}T10:00` })

    const reservationUuid = await useCase.execute({
      courtUuid: court.uuid,
      ...body,
      amountInCents: 900,
    })

    expect(
      customerNotificationGateway.sendReservationConfirmed,
    ).toHaveBeenCalledOnce()
    const [message] = customerNotificationGateway.sendReservationConfirmed.mock.calls[0]
    expect(message).toMatchObject({
      customerName: body.customer.fullName,
      customerEmail: body.customer.email,
      courtUuid: court.uuid,
      reservationUuid,
      amountInCents: 900,
      paymentChannel: PaymentChannel.DESK,
    })
    const isValid = await reservationAccessTokenStore.verify(
      reservationUuid as ReservationUuid,
      message.accessToken,
    )
    expect(isValid).toBe(true)
  })

  it('should keep the reservation when the confirmation email cannot be sent', async () => {
    const court = await saveCourt()
    customerNotificationGateway.sendReservationConfirmed.mockRejectedValueOnce(
      new Error('Sending the email failed'),
    )

    const reservationUuid = await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
    })

    const found = await courtRepository.findByUuid(court.uuid)
    expect(found?.activeAndPendingReservations[0].uuid).toBe(reservationUuid)
  })

  it('should never call the payment gateway', async () => {
    const court = await saveCourt()

    await useCase.execute({
      courtUuid: court.uuid,
      ...getReserveCourtBody({ startTime: `${DAY}T10:00` }),
    })

    expect(paymentGateway.createPayment).not.toHaveBeenCalled()
    expect(paymentGateway.createRefund).not.toHaveBeenCalled()
  })
})
