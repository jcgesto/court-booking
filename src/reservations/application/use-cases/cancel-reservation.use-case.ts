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
import type { Payment } from '../../domain/payment/payment.entity.js'
import { ReservationWithoutPaymentError } from '../errors/reservation-without-payment.error.js'
import { CancellationRequester } from './cancellation-requester.enum.js'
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
    const {
      timeZone,
      cancellationDeadlineInHours,
    } = await this.getClubSettingsQuery.execute()

    const deadlineInHours = cancellationDeadlineInHours[requestedBy]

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

    if (payment.isRefundedAtDesk()) {
      await this.cancelReservationRefundedAtDesk(
        courtUuid,
        reservationUuid,
        requestedAt,
        deadlineInHours,
      )
    } else {
      await this.cancelReservationAndRefundThroughGateway(
        courtUuid,
        reservationUuid,
        payment,
        requestedAt,
        deadlineInHours,
      )
    }
  }

  /** Cancels the reservation and leaves its payment as it is: the club returns the money at the desk. */
  private async cancelReservationRefundedAtDesk(
    courtUuid: CourtUuid,
    reservationUuid: ReservationUuid,
    requestedAt: Temporal.PlainDateTime,
    deadlineInHours: number,
  ) {
    await this.lockManager.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      court.cancelReservation(reservationUuid, requestedAt, deadlineInHours)

      await this.courtRepository.save(court)
    })
  }

  /** Requests the refund from the payment gateway, outside the lock, and then cancels the reservation and records the refund. */
  private async cancelReservationAndRefundThroughGateway(
    courtUuid: CourtUuid,
    reservationUuid: ReservationUuid,
    payment: Payment,
    requestedAt: Temporal.PlainDateTime,
    deadlineInHours: number,
  ) {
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

      const isRefundAlreadyRecorded = payment.gatewayRefundId !== null

      if (isRefundAlreadyRecorded) {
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
