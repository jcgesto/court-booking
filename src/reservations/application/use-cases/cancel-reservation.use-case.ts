import { Injectable } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import {
  PaymentGateway,
  RefundCreationStatus,
} from '../ports/payment.gateway.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { ConfigService } from '@nestjs/config'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'

const DEADLINE_IN_HOURS = 24

@Injectable()
export class CancelReservationUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly locks: LockManager,
    private readonly paymentGateway: PaymentGateway,
    private readonly configService: ConfigService,
  ) {}

  async execute(reservationUuid: ReservationUuid) {
    const court =
      await this.courtRepository.findByReservationUuid(reservationUuid)

    if (!court) {
      throw new ReservationNotFoundError()
    }

    const payment =
      await this.paymentRepository.findByReservationUuid(reservationUuid)

    if (!payment) {
      throw new ReservationWithoutPaymentError()
    }

    const requestedAt = this.getLocalNow()

    court.ensureReservationCanBeCanceled(
      reservationUuid,
      requestedAt,
      DEADLINE_IN_HOURS,
    )
    const { paymentUuid, gatewayPaymentId } =
      payment.ensureRefundCanBeRequested()

    const refundRequestResult = await this.paymentGateway.createRefund({
      reservationUuid,
      paymentUuid,
      gatewayPaymentId,
    })

    const { uuid: courtUuid } = court

    await this.locks.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      const payment =
        await this.paymentRepository.findByReservationUuid(reservationUuid)

      if (!payment) {
        throw new ReservationWithoutPaymentError()
      }

      // The refund.created webhook may have applied this refund while the gateway was being called.
      if (payment.gatewayRefundId) {
        return
      }

      const { refundId, status } = refundRequestResult

      court.cancelReservation(reservationUuid, requestedAt, DEADLINE_IN_HOURS)
      payment.requestRefund(refundId)

      if (status === RefundCreationStatus.SUCCESS) {
        payment.confirmRefund()
      }

      await this.courtRepository.save(court)
      await this.paymentRepository.save(payment)
    })
  }

  private getLocalNow(): Temporal.PlainDateTime {
    // TODO: time zone is currently fixed and it comes from the environment.
    // When including multiclub support, it will come from the configuration of the club itself.
    const localTimeZone =
      this.configService.getOrThrow<string>('LOCAL_TIME_ZONE')

    return Temporal.Now.plainDateTimeISO(localTimeZone)
  }
}
