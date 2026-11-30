import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { PaymentNotFoundError } from '../errors/payment-not-found.error.js'
import { CourtNotFoundError } from '../errors/court-not-found.error.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { RefundCreationStatus } from '../ports/payment.gateway.js'

@Injectable()
export class HandleRefundCreatedUseCase {
  constructor(
    private readonly courtRepository: CourtRepository,
    private readonly paymentRepository: PaymentRepository,
    private readonly locks: LockManager,
  ) {}

  async execute(
    gatewayPaymentId: string,
    refundId: string,
    status: RefundCreationStatus,
  ): Promise<void> {
    const payment =
      await this.paymentRepository.findByGatewayPaymentId(gatewayPaymentId)

    if (!payment) {
      throw new PaymentNotFoundError()
    }

    // Usual case, refund created webhook executed after cancellation use case
    const refundIsAlreadyApplied = payment.gatewayRefundId
    if (refundIsAlreadyApplied) {
      return
    }

    const { reservationUuid } = payment
    const court =
      await this.courtRepository.findByReservationUuid(reservationUuid)

    if (!court) {
      throw new ReservationNotFoundError()
    }

    const { uuid: courtUuid } = court

    await this.locks.withLock(courtLockKey(courtUuid), async () => {
      const court = await this.courtRepository.findByUuid(courtUuid)

      if (!court) {
        throw new CourtNotFoundError()
      }

      const payment =
        await this.paymentRepository.findByGatewayPaymentId(gatewayPaymentId)

      if (!payment) {
        throw new PaymentNotFoundError()
      }

      // The cancellation use case may have applied it while this was waiting for the lock.
      const refundIsAlreadyApplied = payment.gatewayRefundId
      if (refundIsAlreadyApplied) {
        return
      }

      court.cancelReservationAfterRefund(reservationUuid)
      payment.requestRefund(refundId)

      if (status === RefundCreationStatus.SUCCESS) {
        payment.confirmRefund()
      }

      await this.courtRepository.save(court)
      await this.paymentRepository.save(payment)
    })
  }
}
