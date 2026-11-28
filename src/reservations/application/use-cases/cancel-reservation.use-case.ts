import { Injectable } from '@nestjs/common'
import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import {
  PaymentGatewayPort,
  RefundCreationStatus,
} from '../ports/payment-gateway.port.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { ConfigService } from '@nestjs/config'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'

@Injectable()
export class CancelReservationUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly locks: LockManager,
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly configService: ConfigService,
  ) {}

  async execute(reservationUuid: ReservationUuid) {
    const court =
      await this.courtRepository.findByReservationUuid(reservationUuid)

    if (!court) {
      throw new ReservationNotFoundError()
    }

    const requestedAt = this.getLocalNow()
    const refundablePayment = court.ensureReservationCanBeCancelled(
      reservationUuid,
      requestedAt,
    )

    const refundRequestResult = await this.paymentGateway.createRefund({
      reservationUuid: reservationUuid,
      paymentUuid: refundablePayment.paymentUuid,
      gatewayPaymentId: refundablePayment.gatewayPaymentId,
    })

    const { uuid: courtUuid } = court

    await this.locks.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      const { refundId, status } = refundRequestResult

      court.cancelReservation(reservationUuid, requestedAt, refundId)

      if (status === RefundCreationStatus.SUCCESS) {
        court.confirmReservationRefund(reservationUuid)
      }

      await this.courtRepository.save(court)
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
