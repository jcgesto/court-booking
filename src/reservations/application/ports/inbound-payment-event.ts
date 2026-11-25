import { ReservationUuid } from '../../domain/reservation/reservation-uuid.type.js'

export enum InboundPaymentEventType {
  PAYMENT_COMPLETE = 'PAYMENT_COMPLETE',
  IGNORE = 'IGNORE',
}

export type InboundPaymentEvent =
  InboundPaymentCompleteEvent | InboundIgnoreEvent

export interface InboundPaymentCompleteEvent {
  action: InboundPaymentEventType.PAYMENT_COMPLETE
  reservationUuid: ReservationUuid
  /** Null when nothing was charged: a total of 0 creates no payment in the gateway. */
  gatewayPaymentId: string | null
}

export interface InboundIgnoreEvent {
  action: InboundPaymentEventType.IGNORE
}
