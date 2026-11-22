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
import { PaymentGatewayPort } from '../ports/payment-gateway.port.js'
import { Reservation } from '../../domain/reservation/reservation.entity.js'
import { Court } from '../../domain/court/court.entity.js'
import { ConfigService } from '@nestjs/config'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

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
    private readonly locks: LockManager,
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly configService: ConfigService,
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

    const { court, reservation } = await this.locks.withLock(
      courtLockKey(input.courtUuid),
      async () => {
        const court = await this.courtRepository.findByUuid(input.courtUuid)
        if (!court) {
          throw new CourtNotFoundError()
        }

        const reservation = court.reserveCourt(customer, reservationRange)
        await this.courtRepository.save(court)

        return { court, reservation }
      },
    )

    const { payment } = reservation

    // Outside of lock and transactional context to avoid a third party blocking execution for too long
    const createPaymentResult = await this.paymentGateway.createPayment({
      amountInCents: payment.amount,
      reservationUuid: reservation.uuid,
      paymentUuid: payment.uuid,
      productName: this.getProductName(court, reservation),
      callbackUrl: this.getCallbackUrl(reservation.uuid),
    })

    await this.locks.withLock(courtLockKey(input.courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(input.courtUuid)
      if (!court) {
        throw new CourtNotFoundError()
      }

      court.assignReservationCheckoutId(
        reservation.uuid,
        createPaymentResult.checkoutId,
      )

      await this.courtRepository.save(court)
    })

    return createPaymentResult.checkoutUrl
  }

  // Provisionally situated in this use case until the need to move to an inner layer such as domain appears (i.e product name used in other components of the application)
  private getProductName(court: Court, reservation: Reservation) {
    const courtName = court.name
    const reservationDate = reservation.startTime.value.toPlainDate().toString()
    const startTime = reservation.startTime.value.toPlainTime().toString()
    const endTime = reservation.endTime.value.toPlainTime().toString()

    return `Reserva ${courtName} · ${reservationDate}, ${startTime} - ${endTime}`
  }

  private getCallbackUrl(reservationUuid: ReservationUuid): string {
    const baseUrl = this.configService.getOrThrow('FRONTEND_BASE_URL')

    return `${baseUrl}/reservation/${reservationUuid}/success`
  }
}
