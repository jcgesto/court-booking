import { Injectable, Logger } from '@nestjs/common'
import { PaymentRepository } from '../../domain/payment/payment.repository.js'
import { PaymentNotFoundError } from '../errors/payment-not-found.error.js'
import { courtLockKey } from '../reservations.lock-key.js'
import { LockManager } from '../../../shared/application/lock.manager.js'
import { CourtRepository } from '../../domain/court/court.repository.js'
import { ReservationNotFoundError } from '../../domain/court/reservation-not-found.error.js'
import { PaymentGateway } from '../ports/payment.gateway.js'
import { GatewayRefundStatus } from '../ports/gateway-refund-status.enum.js'

@Injectable()
export class HandleRefundUpdatedUseCase {
  private readonly logger = new Logger(HandleRefundUpdatedUseCase.name)

  constructor(
    private readonly paymentGateway: PaymentGateway,
    private readonly paymentRepository: PaymentRepository,
    private readonly courtRepository: CourtRepository,
    private readonly lockManager: LockManager,
  ) {}

  async execute(gatewayPaymentId: string, refundId: string): Promise<void> {
    const payment =
      await this.paymentRepository.findByGatewayPaymentId(gatewayPaymentId)

    if (!payment) {
      throw new PaymentNotFoundError()
    }

    if (
      payment.gatewayRefundId !== null &&
      payment.gatewayRefundId !== refundId
    ) {
      this.logger.warn('Refund of a payment that already has another refund', {
        gatewayPaymentId,
        refundId,
        paymentRefundId: payment.gatewayRefundId,
      })
      return
    }

    const court = await this.courtRepository.findByReservationUuid(
      payment.reservationUuid,
    )

    if (!court) {
      throw new ReservationNotFoundError()
    }

    const gatewayRefund = await this.paymentGateway.getRefund(refundId)

    if (!gatewayRefund.status) {
      this.logger.warn('Refund with a status the platform does not handle', {
        gatewayPaymentId,
        refundId,
      })
      return
    }

    const { uuid: courtUuid } = court
    const { uuid: paymentUuid } = payment

    await this.lockManager.withLock(courtLockKey(courtUuid), async () => {
      const payment = await this.paymentRepository.findByUuid(paymentUuid)

      if (!payment) {
        throw new PaymentNotFoundError()
      }

      const court = await this.courtRepository.findByReservationUuid(
        payment.reservationUuid,
      )

      if (!court) {
        throw new ReservationNotFoundError()
      }

      const isRefundAlreadyRegistered = Boolean(payment.gatewayRefundId)
      if (!isRefundAlreadyRegistered) {
        court.cancelReservationAfterRefund(payment.reservationUuid)
        await this.courtRepository.save(court)

        payment.requestRefund(refundId)
      }

      if (gatewayRefund.status === GatewayRefundStatus.SUCCEEDED) {
        payment.confirmRefund()
      } else if (gatewayRefund.status === GatewayRefundStatus.FAILED) {
        payment.failRefund()
      }

      await this.paymentRepository.save(payment)
    })
  }
}
