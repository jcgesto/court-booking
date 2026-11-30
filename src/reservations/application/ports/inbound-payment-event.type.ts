import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'
import type { RefundCreationStatus } from './payment.gateway.js'

export enum InboundPaymentEventType {
  PAYMENT_COMPLETE = 'PAYMENT_COMPLETE',
  IGNORE = 'IGNORE',
  REFUND_CREATED = 'REFUND_CREATED',
  REFUND_SUCCEEDED = 'REFUND_SUCCEEDED',
  REFUND_FAILED = 'REFUND_FAILED',
}

export type InboundPaymentEvent =
  | InboundPaymentCompleteEvent
  | InboundIgnoreEvent
  | InboundRefundCreatedEvent
  | InboundRefundUpdatedEvent
  | InboundRefundFailedEvent

export interface InboundPaymentCompleteEvent {
  action: InboundPaymentEventType.PAYMENT_COMPLETE
  reservationUuid: ReservationUuid
  /** Null when the gateway has no payment for it. */
  gatewayPaymentId: string | null
}

export interface InboundIgnoreEvent {
  action: InboundPaymentEventType.IGNORE
}

export interface InboundRefundCreatedEvent {
  action: InboundPaymentEventType.REFUND_CREATED
  gatewayPaymentId: string
  refundId: string
  status: RefundCreationStatus
}

export interface InboundRefundUpdatedEvent {
  action: InboundPaymentEventType.REFUND_SUCCEEDED
  gatewayPaymentId: string
}

export interface InboundRefundFailedEvent {
  action: InboundPaymentEventType.REFUND_FAILED
  gatewayPaymentId: string
}
