import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export enum InboundPaymentEventType {
  PAYMENT_COMPLETE = 'PAYMENT_COMPLETE',
  IGNORE = 'IGNORE',
  REFUND_UPDATED = 'REFUND_UPDATED',
}

export type InboundPaymentEvent =
  InboundPaymentCompleteEvent | InboundIgnoreEvent | InboundRefundUpdatedEvent

export interface InboundPaymentCompleteEvent {
  action: InboundPaymentEventType.PAYMENT_COMPLETE
  reservationUuid: ReservationUuid
  /** Null when the gateway has no payment for it. */
  gatewayPaymentId: string | null
}

export interface InboundIgnoreEvent {
  action: InboundPaymentEventType.IGNORE
}

export interface InboundRefundUpdatedEvent {
  action: InboundPaymentEventType.REFUND_UPDATED
  gatewayPaymentId: string
  refundId: string
}
