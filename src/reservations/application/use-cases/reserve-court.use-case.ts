import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { Customer } from '../../domain/customer/customer.entity.js'
import { Email } from '../../domain/customer/email.value-object.js'
import { PhoneNumber } from '../../domain/customer/phone-number.value-object.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { ReservationRange } from '../../domain/shared/reservation-range.value-object.js'
import { ReservationDate } from '../../domain/shared/reservation-date.value-object.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { Reservation } from '../../domain/reservation/reservation.entity.js'
import { Court } from '../../domain/court/court.entity.js'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { Payment } from '../../domain/payment/payment.entity.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import { GetClubSettingsQuery } from '../ports/get-club-settings.query.js'
import { SlotDuration } from '../../domain/shared/slot-duration.value-object.js'
import { PaymentChannel } from '../../domain/shared/payment-channel.enum.js'

export interface ReserveCourtInput {
  courtUuid: CourtUuid
  startTime: string
  endTime: string
  customer: {
    fullName: string
    email: string
    phoneNumber: string
  }
}

@Injectable()
export class ReserveCourtUseCase {
  public constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly lockManager: LockManager,
    private readonly paymentGateway: PaymentGateway,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  public async execute(input: ReserveCourtInput): Promise<string> {
    const {
      customer: inputCustomer,
      startTime: inputStartTime,
      endTime: inputEndTime,
    } = input

    const customer = Customer.create(
      inputCustomer.fullName,
      Email.create(inputCustomer.email),
      PhoneNumber.create(inputCustomer.phoneNumber),
    )

    const reservationRange = ReservationRange.create(
      ReservationDate.create(inputStartTime),
      ReservationDate.create(inputEndTime),
    )

    const clubSettings = await this.getClubSettingsQuery.execute()
    const slotDuration = SlotDuration.create(clubSettings.slotDurationInMinutes)

    const {
      court,
      reservation,
      payment: storedPayment,
    } = await this.lockManager.withLock(
      courtLockKey(input.courtUuid),
      async () => {
        const court = await this.courtRepository.findByUuid(input.courtUuid)

        if (!court) {
          throw new CourtNotFoundError()
        }

        const courtReservation = court.reserveCourt(
          customer,
          reservationRange,
          PaymentChannel.ONLINE,
          slotDuration,
        )
        await this.courtRepository.save(court)

        const payment = Payment.create(
          courtReservation.reservation.uuid,
          courtReservation.amount,
          PaymentChannel.ONLINE,
        )
        await this.paymentRepository.save(payment)

        return {
          court,
          reservation: courtReservation.reservation,
          payment,
        }
      },
    )

    const callbackUrl = this.getCallbackUrl(
      clubSettings.frontendBaseUrl,
      reservation.uuid,
    )

    // Outside of lock and transactional context to avoid a third party blocking execution for too long
    const createPaymentResult = await this.paymentGateway.createPayment({
      amountInCents: storedPayment.amount,
      reservationUuid: reservation.uuid,
      paymentUuid: storedPayment.uuid,
      productName: this.getProductName(court, reservation),
      callbackUrl,
    })

    await this.lockManager.withLock(courtLockKey(input.courtUuid), async () => {
      const payment = await this.paymentRepository.findByUuid(
        storedPayment.uuid,
      )

      if (!payment) {
        throw new ReservationWithoutPaymentError()
      }

      payment.assignCheckoutId(createPaymentResult.checkoutId)

      await this.paymentRepository.save(payment)
    })

    return createPaymentResult.checkoutUrl
  }

  private getProductName(court: Court, reservation: Reservation) {
    const courtName = court.name
    const reservationDate = reservation.startTime.value.toPlainDate().toString()
    const startTime = reservation.startTime.value.toPlainTime().toString()
    const endTime = reservation.endTime.value.toPlainTime().toString()

    return `Reservation ${courtName} · ${reservationDate}, ${startTime} - ${endTime}`
  }

  private getCallbackUrl(
    frontendBaseUrl: string,
    reservationUuid: ReservationUuid,
  ): string {
    return `${frontendBaseUrl}/reservation/${reservationUuid}/success`
  }
}
