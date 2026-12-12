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
import type { CourtUuid } from '../../domain/court/court-uuid.type.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import { CancellationRequester } from './cancellation-requester.enum.js'
import { DEADLINE_IN_HOURS_BY_REQUESTER } from '../reservations.cancellation-deadline.js'
import { GetClubSettingsQuery } from '../ports/get-club-settings.query.js'

@Injectable()
export class CancelReservationUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly lockManager: LockManager,
    private readonly paymentGateway: PaymentGateway,
    private readonly getClubSettingsQuery: GetClubSettingsQuery,
  ) {}

  async execute(
    courtUuid: CourtUuid,
    reservationUuid: ReservationUuid,
    requestedBy: CancellationRequester,
  ) {
    const { timeZone } = await this.getClubSettingsQuery.execute()
    const deadlineInHours = DEADLINE_IN_HOURS_BY_REQUESTER[requestedBy]

    const court = await this.courtRepository.findByUuid(courtUuid)

    if (!court) {
      throw new CourtNotFoundError()
    }

    const requestedAt = Temporal.Now.plainDateTimeISO(timeZone)

    court.ensureReservationCanBeCanceled(
      reservationUuid,
      requestedAt,
      deadlineInHours,
    )

    const payment = await this.paymentRepository.findByReservationUuid(reservationUuid)

    if (!payment) {
      throw new ReservationWithoutPaymentError()
    }

    const {
      paymentUuid,
      gatewayPaymentId,
    } = payment.ensureRefundCanBeRequested()

    const refundRequestResult = await this.paymentGateway.createRefund({
      reservationUuid,
      paymentUuid,
      gatewayPaymentId,
    })

    await this.lockManager.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      const payment = await this.paymentRepository.findByReservationUuid(reservationUuid)

      if (!payment) {
        throw new ReservationWithoutPaymentError()
      }

      // The refund.created webhook may have applied this refund while the gateway was being called.
      if (payment.gatewayRefundId) {
        return
      }

      const {
        refundId,
        status,
      } = refundRequestResult

      court.cancelReservation(reservationUuid, requestedAt, deadlineInHours)
      payment.requestRefund(refundId)

      if (status === RefundCreationStatus.SUCCESS) {
        payment.confirmRefund()
      }

      await this.courtRepository.save(court)
      await this.paymentRepository.save(payment)
    })
  }
}
